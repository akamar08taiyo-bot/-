"""説明文に入れる画面の見本（赤い枠と赤い文字で、見る場所・入力する場所を示す）。
営業所と担当者は「設定」のタブの中の表で選ぶ形。資料のタブの右の枠に、担当者を手入力することもできる。
もとの画像（img7/）は、行橋営業所を選んだ状態のExcelファイルを、Excelと同じ列幅の比率で描いたもの。
枠を付ける場所は、画像の色から自動で探す（シートの配置が変わっても、ずれないように）。"""
from PIL import Image, ImageDraw, ImageFont

RED = (228, 0, 20)
BOLD = "/root/.local/share/fonts/BIZUDPGothic_700Bold.ttf"
AMBER, YEL, TEAL, GREY, LIGHT, PANEL = (255, 241, 201), (255, 242, 168), (31, 110, 117), (230, 234, 235), (227, 240, 241), (75, 107, 136)
ORANGE = (255, 199, 102)


def runs(im, fixed, color, vertical=True, tol=10, min_len=8):
    """fixed の位置で縦（または横）に見て、color が続く範囲を返す。"""
    n = im.height if vertical else im.width
    out, start = [], None
    for i in range(n):
        p = im.getpixel((fixed, i) if vertical else (i, fixed))
        ok = all(abs(a - b) <= tol for a, b in zip(p[:3], color))
        if ok and start is None:
            start = i
        if not ok and start is not None:
            if i - start >= min_len:
                out.append((start, i - 1))
            start = None
    if start is not None and n - start >= min_len:
        out.append((start, n - 1))
    return out


def extent(im, y, color, tol=10):
    """y の高さで横に見て、color がある範囲の左端と右端（途中の文字は飛ばす）。"""
    r = runs(im, y, color, vertical=False, tol=tol, min_len=4)
    return r[0][0], r[-1][1]


def figure(im, crop, marks, out, pad=12, font_px=34, line_w=6, scale=1.0, extras=None):
    """marks: [dict(box=(x1,y1,x2,y2)（元の画像の座標）, text=文字, at=right/inside/below/above, letter=丸文字)]。
    文字の札は、図の中に必ず収める（図からはみ出さない）。extras(draw, ox, oy)：枠より先に描く飾り。"""
    x0, y0, x1, y1 = crop
    part = im.convert("RGB").crop(crop)
    canvas = Image.new("RGB", (part.width + pad * 2, part.height + pad * 2), "white")
    canvas.paste(part, (pad, pad))
    d = ImageDraw.Draw(canvas)
    if extras:
        extras(d, pad - x0, pad - y0)
    font = ImageFont.truetype(BOLD, font_px)
    for m in marks:
        bx1, by1, bx2, by2 = m["box"]
        box = (bx1 - x0 + pad - 5, by1 - y0 + pad - 5, bx2 - x0 + pad + 5, by2 - y0 + pad + 5)
        d.rounded_rectangle(box, radius=8, outline=RED, width=line_w)
        text = m.get("text")
        if text:
            tw, th = d.textlength(text, font=font), font_px
            px, py = 14, 8
            at = m.get("at", "right")
            if at == "right":
                tx, ty = box[2] + 16, (box[1] + box[3]) / 2 - th / 2 - py
            elif at == "inside":
                tx, ty = box[2] - tw - px * 2 - 12, (box[1] + box[3]) / 2 - th / 2 - py
            elif at == "above":
                tx, ty = box[0], box[1] - th - py * 2 - 10
            else:   # below
                tx, ty = (box[0] + box[2]) / 2 - tw / 2 - px, box[3] + 10
            tx, ty = tx + m.get("dx", 0), ty + m.get("dy", 0)
            assert tw + px * 2 + 12 <= canvas.width and th + py * 2 + 12 <= canvas.height, f"札が図より大きい: {text}"
            tx = max(6, min(canvas.width - tw - px * 2 - 6, tx))
            ty = max(6, min(canvas.height - th - py * 2 - 6, ty))
            d.rounded_rectangle((tx, ty, tx + tw + px * 2, ty + th + py * 2), radius=8, fill="white", outline=RED, width=3)
            d.text((tx + px, ty + py - 2), text, fill=RED, font=font)
        if m.get("letter"):
            r = int(font_px * 0.72)
            cx, cy = (box[2] - 2 if m.get("corner") == "tr" else box[0] + 2) + m.get("ldx", 0), box[1] + 2
            cx, cy = min(canvas.width - r - 2, max(r + 2, cx)), max(r + 2, cy)
            d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=RED, outline="white", width=3)
            lw = d.textlength(m["letter"], font=font)
            d.text((cx - lw / 2, cy - font_px / 2 - 2), m["letter"], fill="white", font=font)
    d.rectangle((0, 0, canvas.width - 1, canvas.height - 1), outline=(203, 213, 225), width=2)
    if scale != 1.0:
        canvas = canvas.resize((round(canvas.width * scale), round(canvas.height * scale)), Image.LANCZOS)
    canvas.save(out)
    print(out, canvas.size)


# ================= 「設定」のタブ：営業所と担当者 =================
ls = Image.open("img7/list-5.png").convert("RGB")
for y in range(20, 700, 2):                                        # 表の見出し（濃い色の4つ：営業所名・No.・担当者名・携帯）
    heads = runs(ls, y, TEAL, vertical=False, min_len=40)
    if len(heads) >= 4:
        hy = y
        break
heads = heads[:4]
hy1, hy2 = [v for v in runs(ls, heads[0][0] + 12, TEAL, min_len=10) if v[0] <= hy <= v[1]][0]
yel = runs(ls, heads[2][0] + 6, YEL, min_len=10)                  # 担当者名の列の黄色：上に「資料に出す担当者」、下に表の10行
pick = [v for v in yel if v[1] < hy1]
body = [v for v in yel if v[0] > hy2]
assert len(pick) == 1 and len(body) == 10, (pick, body)
pick = pick[0]
sel = [v for v in runs(ls, heads[2][0] + 8, ORANGE, min_len=10) if v[1] < pick[0]][0]   # 「選ばれている営業所」のセル
selx = extent(ls, (sel[0] + sel[1]) // 2, ORANGE)
left, right = heads[0][0], heads[3][1]
TEAL2 = (58, 143, 151)
zip_head = [v for v in runs(ls, hy, TEAL2, vertical=False, tol=14, min_len=40) if v[0] > right][0]   # 右の表の「郵便番号」の見出し
zip_rows = runs(ls, zip_head[0] + 6, YEL, min_len=10)[0]
print("list:", heads, (hy1, hy2), "pick", pick, "sel", sel, selx, body[0], body[-1])
# 上（選ばれている営業所・資料に出す担当者）と下（表）の間を広げて、①の札を置く場所を作る
GAP = 62
crop_right = zip_head[1] + 250
top_part = ls.crop((left - 12, sel[0] - 12, crop_right, pick[1] + 8))
table_part = ls.crop((left - 12, hy1 - 6, crop_right, body[-1][1] + 12))
comp = Image.new("RGB", (top_part.width, top_part.height + GAP + table_part.height), "white")
comp.paste(top_part, (0, 0))
comp.paste(table_part, (0, top_part.height + GAP))
comp.save("fig7/_list_src.png")
X = lambda x: x - (left - 12)
YT = lambda y: y - (sel[0] - 12)                                   # 上の部分の縦の座標
YB = lambda y: y - (hy1 - 6) + top_part.height + GAP               # 表の部分の縦の座標
bx2 = X(heads[0][1])                                               # 「営業所名」の見出しの右端
px2 = X(heads[2][1])                                               # 「資料に出す担当者」のセルの右端


def buttons(d, ox, oy):
    """Excelの画面に出る ▼ のボタンの見本：「営業所名」の見出しの右端（フィルター）と、「資料に出す担当者」のセルの右（一覧）。"""
    for size, x2, yc in ((30, bx2 - 6 + ox, (YB(hy1) + YB(hy2)) // 2 + oy), (26, px2 + 26 + 3 + ox, (YT(pick[0]) + YT(pick[1])) // 2 + oy)):
        d.rounded_rectangle((x2 - size, yc - size // 2, x2, yc + size // 2), radius=4, fill=(245, 247, 248), outline=(120, 130, 135), width=2)
        d.polygon([(x2 - size + 8, yc - 5), (x2 - 8, yc - 5), (x2 - size // 2, yc + 7)], fill=(40, 50, 55))


phone_w = heads[3][1] - heads[3][0]
figure(comp, (0, 0, comp.width, comp.height), [
    dict(box=(X(heads[0][0]), YB(hy1), X(heads[0][1]), YB(hy2)), text="① ▼ を押して、営業所を選ぶ", at="above", dy=4),
    dict(box=(X(heads[2][0]), YB(body[0][0]), X(heads[3][1]), YB(body[-1][1])), text="② 上から順に入力", at="inside", dy=110, dx=-16),
    dict(box=(X(selx[0]), YT(sel[0]), X(selx[1]), YT(sel[1])), text="選ばれている営業所が出る", at="right"),
    dict(box=(X(heads[2][0]), YT(pick[0]), X(heads[2][1]), YT(pick[1])), text="③ ▼ から担当者を選ぶ", at="right", dx=phone_w + 14),
    dict(box=(X(zip_head[0]), YB(hy1), X(zip_head[1]), YB(zip_rows[1])), text="住所・TEL・FAXは右側", at="below", dx=110),
], "fig7/list_staff.png", font_px=34, line_w=6, extras=buttons)

# ================= 「設定」のタブ：日数・期間の目安 =================
st = Image.open("img7/days-5.png").convert("RGB")
for y in range(80, 500):                                           # 表の見出しの帯
    r = runs(st, y, TEAL, vertical=False, min_len=400)
    if r:
        (tx1, tx2), hy = r[0], y
        break
head_y = [v for v in runs(st, tx1 + 3, TEAL, min_len=10) if v[0] <= hy <= v[1]][0]
for y in range(head_y[1] + 3, head_y[1] + 110):                    # 入力欄（黄色）の左右
    r = runs(st, y, YEL, vertical=False, min_len=100)
    if r:
        cx1, cx2 = r[0]
        break
rows = runs(st, cx1 + 6, YEL, min_len=15)                          # 黄色の入力欄：日数4つ（A、Bが2つ、C）
assert len(rows) == 4, rows
(d1a, d1b_), (d2a, d2b_), (d3a, d3b_), (d4a, d4b_) = rows
print("settings:", (tx1, tx2), (cx1, cx2), rows)
K = (tx2 - tx1) / 1294                                             # 以前の図と同じ見た目になるよう、印の大きさを画像の大きさに合わせる
img = st.crop((tx1 - 10, head_y[0] - 5, tx2 + 10, d4b_ + 8))
TM = round(72 * K)                                                 # 上に余白を足して、「ここを確認する」の札を見出しの上に置く
comp = Image.new("RGB", (img.width, img.height + TM), "white")
comp.paste(img, (0, TM))
img = comp
L = lambda x: x - (tx1 - 10)
T = lambda y: y - (head_y[0] - 5) + TM
m = round(8 * K)
hh = head_y[1] - head_y[0] + 5                                     # 見出しの行の高さ
r_letter = round(34 * K * 0.72)
figure(img, (0, 0, img.width, img.height), [
    dict(box=(L(cx1), T(d1a), L(cx2), T(d4b_)), text="ここを確認する", at="above", dy=-hh),
    dict(box=(L(cx1) + m, T(d1a) + m, L(cx2) - m, T(d1b_) - m + 2), letter="A", ldx=-round(r_letter * 0.6)),
    dict(box=(L(cx1) + m, T(d2a) + m, L(cx2) - m, T(d3b_) - m + 2), letter="B", ldx=-round(r_letter * 0.6)),      # B は、タブごとに1つずつ（2行）
    dict(box=(L(cx1) + m, T(d4a) + m, L(cx2) - m, T(d4b_) - m + 2), letter="C", ldx=-round(r_letter * 0.6)),
], "fig7/settings_days.png", font_px=round(34 * K), line_w=round(6 * K), pad=round(12 * K))

# ================= 資料に入る場所：チラシの連絡先 =================
fl = Image.open("img7/f-1.png").convert("RGB")
best = (0, 0, 0)
for x in range(fl.width // 4, fl.width // 2, 40):                 # 連絡先の台紙（いちばん下の、背の高い青い部分）
    for v in runs(fl, x, PANEL, tol=12, min_len=4):
        if v[0] > fl.height * 0.7 and v[1] > best[2]:
            best = (x, v[0], v[1])
bottom = best[2]
px = extent(fl, bottom - 3, PANEL, tol=12)


def panel_width(y):
    r = runs(fl, y, PANEL, vertical=False, tol=12, min_len=4)
    return r[-1][1] - r[0][0] if r else 0


top = bottom
while top > 0 and panel_width(top - 1) > (px[1] - px[0]) * 0.9:
    top -= 1                                                      # 台紙の上端まで上がる
h = bottom - top
print("flyer panel:", px, (top, bottom))
figure(fl, (px[0] - 10, top - 14, px[1] + 10, bottom + 10), [
    dict(box=(px[0] + 10, top + 8, px[1] - 10, top + round(h * 0.74)), letter="1", corner="tr"),
    dict(box=(px[0] + 10, top + round(h * 0.77), px[1] - 10, bottom - 8), letter="2", corner="tr"),
], "fig7/result_flyer.png", font_px=30, pad=22)

# ================= 資料に入る場所：介護保険の流れの「お問い合わせ先」 =================
d1 = Image.open("img7/h-1.png").convert("RGB")
best = (0, 0, 0)
for x in range(10, d1.width // 3):                                # 左の枠線（濃い色）が上から下まで続いている場所
    for v in runs(d1, x, TEAL, min_len=100):
        if v[0] > d1.height * 0.8 and v[1] - v[0] > best[2] - best[1]:
            best = (x, v[0], v[1])
fy1, fy2 = best[1], best[2]
fx = extent(d1, fy1 + 2, TEAL)                                    # 帯の左右（上の枠線で測る）
light = [v for v in runs(d1, fx[1] - 60, LIGHT, min_len=20) if v[0] > fy1][-1]
print("handout footer:", fx, (fy1, fy2), light)
figure(d1, (fx[0] - 8, fy1 - 8, fx[1] + 8, fy2 + 10), [
    dict(box=(fx[0] + 8, fy1 + 6, fx[1] - 8, light[0] - 6), letter="1", corner="tr"),
    dict(box=(fx[0] + 8, light[0] + 2, fx[1] - 8, light[1] - 2), letter="2", corner="tr"),
], "fig7/result_handout.png", font_px=30, pad=22)

# ================= 日数の目安が出る場所（表面：B と A、裏面：C） =================
band_b = runs(d1, fx[0] + 15, AMBER, min_len=6)[0]                # タイトルの下の帯（左端で測る。文字がない場所）
badge_a = runs(d1, fx[1] - 15, AMBER, min_len=6)[1]               # 手順4と5の間の帯（右端で測る）
ax = extent(d1, (badge_a[0] + badge_a[1]) // 2, AMBER)
print("front amber:", band_b, badge_a, ax)
figure(d1, (fx[0] - 6, band_b[0] - 84, fx[1] + 6, band_b[1] + 8), [
    dict(box=(fx[0] + 2, band_b[0] + 1, fx[1] - 2, band_b[1] - 1), letter="B")], "fig7/front_total.png")
figure(d1, (fx[0] - 6, badge_a[0] - 108, fx[1] + 6, badge_a[1] + 78), [
    dict(box=(ax[0] + 2, badge_a[0] + 1, ax[1] - 2, badge_a[1] - 1), letter="A")], "fig7/front_badge.png")
d2 = Image.open("img7/h-2.png").convert("RGB")
badge_c = runs(d2, fx[1] - 15, AMBER, min_len=6)[0]
cxr = extent(d2, (badge_c[0] + badge_c[1]) // 2, AMBER)
figure(d2, (fx[0] - 6, badge_c[0] - 96, fx[1] + 6, badge_c[1] + 96), [
    dict(box=(cxr[0] + 2, badge_c[0] + 1, cxr[1] - 2, badge_c[1] - 1), letter="C")], "fig7/back_badge.png")

# ================= 手入力の枠（資料のタブの、お問い合わせ先の右。印刷されない） =================
mi = Image.open("img7/manual-1.png").convert("RGB")
# 右の枠：黄色の入力欄（担当者名・携帯）
best = None
for x in range(mi.width - 40, mi.width // 2, -6):
    v = runs(mi, x, YEL, min_len=20)
    if len(v) >= 1:
        best = (x, v)
        break
ix, yel_runs = best
iy1, iy2 = yel_runs[0][0], yel_runs[-1][1]
ix1, ix2 = extent(mi, (iy1 + iy2) // 2, YEL)
# 枠の見出し（うすい青緑）の上端
panel_top = [v for v in runs(mi, ix1 - 30, LIGHT, min_len=10) if v[1] < iy2][0][0]
# 左：お問い合わせ先（濃い青緑の2段と、うすい色の担当者の段）
for y in range(mi.height):                                         # 濃い青緑の帯の上端（横に長く続くところ）
    r = runs(mi, y, TEAL, vertical=False, min_len=500)
    if r:
        fy1, band_x = y, r[0]
        break
staff = [v for v in runs(mi, band_x[1] - 40, LIGHT, min_len=20) if v[0] > fy1][0]   # 右端の近く（文字のない場所）で測る
fx1, fx2 = band_x                                                 # お問い合わせ先の左右（濃い帯の幅）
print("manual:", (ix1, ix2), (iy1, iy2), "panel top", panel_top, "contact", fy1, staff, (fx1, fx2))
figure(mi, (fx1 - 24, fy1 - 64, ix2 + 26, max(staff[1], iy2) + 74), [
    dict(box=(ix1, iy1, ix2, iy2), text="① ここに入力（印刷されません）", at="above", dy=-int((iy1 - panel_top)) - 4, dx=-120),
    dict(box=(fx1 + 4, staff[0] + 2, fx2 - 4, staff[1] - 2), text="② 入力した担当者が出る", at="below"),
], "fig7/manual.png", font_px=30, line_w=5, pad=16)
