---
name: eigyosho-tantosha-list
description: Excelの資料に、太陽シルバーサービスの営業所（19営業所）と担当者を選ぶ仕組みを組み込む。営業所を選ぶと住所・TEL・FAXが、担当者を選ぶと携帯番号が、資料の連絡先に自動で入る。「営業所を選べるように」「担当者リスト」「連絡先を自動で」「ほかの営業所でも使えるように」と言われたら使う。
---

# 営業所と担当者を選ぶ仕組み（Excel・マクロなし）

部品は `scripts/offices.py`（書式の部品は `build_all.py`）。使い方の実例は kaigo-chirashi-excel の `build_duplex.py` の `build_settings`／`make_book`。

## 組み込み方（openpyxl）
```python
import build_all as ba, offices as of
of.place(top)                                   # 設定シートの何行目から置くか（数式を作る前に呼ぶ）
# 資料のセルに書く式
f'="{of.COMPANY}　"&{of.BRANCH_REF}'             # 会社名＋営業所名
"=" + of.address(of.BRANCH_REF)                 # 〒＋住所
of.field(of.BRANCH_REF, "tel")                  # TEL（"fax" も同じ）
of.or_blank(of.staff_name()); of.or_blank(of.staff_phone())   # 担当者・携帯（空なら手書き用の下線）
# 設定シート：列の幅を of.WIDTHS にしてから
cache = of.build_office_section(ws_setting, "資料の連絡先に自動で入ります。")
ba.inject_cached_values(path, {"設定": cache}, シート名の並び)   # 数式の表示値を先に入れる
```

## 仕組み
- 営業所は、表の見出し「営業所名」のフィルター（▼）で選ぶ。行ごとの `SUBTOTAL(103,…)` で表示中の行を見分け、いちばん上の営業所を「選ばれている営業所」にする。
- 1営業所10行（担当者10人まで）。予備の営業所が2つ。はじめは小倉営業所（確認用に環境変数 `LIST_DEFAULT` で変えられる）。
- 「資料に出す担当者」は、選んだ営業所の担当者だけの一覧（名前の定義「担当者一覧」）。携帯は自動。前の営業所の人が残ると赤い注意が出て、資料には1人目が出る。
- 入力できるのは、選ばれている営業所の行だけ（入力規則）。ほかの営業所の行は灰色。

## 利用者が決めたこと（変えない）
- リストは「設定」シートの中に置く（別のタブにしない）。設定シートに同じ内容を二重に出さない。
- 資料のタブに手入力欄は作らない。担当者は登録して一覧から選ぶ。
- 営業所の一覧は taiyo-kakaku-kyuka リポジトリ（index.html の OFFICES）と同じ内容にそろえる。
- 担当者の氏名と携帯番号は、公開リポジトリのため入れていない。`offices.py` の `STAFF` に入れる（利用者に聞く）。

## 確認
フィルターを変えた写しを `of.apply_filter(ws, ["行橋営業所"])` で作り、recalc.py で計算し直して資料の表示を見る。入力規則と ▼ は実際のExcelでしか確かめられない。
