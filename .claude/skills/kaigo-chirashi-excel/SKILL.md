---
name: kaigo-chirashi-excel
description: 太陽シルバーサービスの両面チラシExcel（介護保険 住宅改修・特定福祉用具購入の流れ／自費ベッドレンタル・レンタル手すり）を作り直す・修正する。「介護保険の流れ」「特福事前申請あり／なし」「チラシのExcel」「営業所・担当者リスト」「設定シート」と言われたら使う。
---

# 介護保険の流れ・チラシのExcelを作る

## できあがるもの
- `介護保険_住宅改修・特定福祉用具購入の流れ_両面.xlsx`：タブ「特福事前申請あり」「特福事前申請なし」（どちらも表＝住宅改修、裏＝特定福祉用具購入）＋「設定」
- `チラシ_自費ベッドレンタル・レンタル手すり_両面.xlsx`：タブ「チラシ（両面）」＋「設定」

## 作り方
```bash
pip install openpyxl fonttools pillow numpy pypdf
# 書体 BIZ UDPGothic を ~/.local/share/fonts に入れる（npm pack @expo-google-fonts/biz-udpgothic）
cd scripts
python3 build_duplex.py 出力フォルダ                       # 介護保険の流れ
python3 build_flyer.py ../assets/photos 出力フォルダ        # チラシ（写真は下の「入れ直すもの」を参照）
```
作成時に、文字のはみ出し確認（audit_overflow.py）が自動で走る。失敗したら文言を短くする。

## 決まりごと（利用者の指示）
- 設定シート：上に「日数・期間の目安」（介護保険のファイルだけ）、下に「営業所と担当者」の表。印刷・参考の説明は置かない。
- 営業所は「営業所名」のフィルター（▼）で選ぶ。はじめは小倉営業所。入力できるのは選んだ営業所の行だけ。
- 担当者は「資料に出す担当者」の ▼（登録した人の一覧）で選ぶ。携帯は自動。資料のタブに手入力欄は作らない。
- 住宅改修の全体の期間はタブごと（あり＝3週間～1か月前後、なし＝1か月前後）。
- 色は落ち着いた配色、余白は狭め（MARGINS）、説明は簡潔に。

## 入れ直すもの（公開リポジトリのため、入れていない）
- 担当者の氏名と携帯番号：`scripts/offices.py` の `STAFF` に入れる（利用者に聞く）。
- チラシの写真：`assets/photos/` に、以前のチラシExcel（またはPowerPoint TSS202610EBH001）から取り出して置く。PowerPointがあれば、そのパスを `build_flyer.py` の1つ目の引数にする。

## 確認の手順
1. `python3 /mnt/skills/public/xlsx/scripts/recalc.py ファイル` で計算エラー0。
2. 営業所のフィルターや担当者を変えた写しを作り（`offices.apply_filter`）、計算し直して資料の表示を確認。
3. 印刷イメージ：`emulate_excel_widths.py` で列幅を0.945倍にした写しを LibreOffice でPDFにする（LibreOfficeは列を約6%広く描く）。
4. fontconfig に「BIZ UDPゴシック」→「BIZ UDPGothic」の別名を入れないと、別の書体で描かれる。
5. Excel本体では確認できないので、フィルター・▼・入力の制限は利用者に見てもらう。

## 使い方の説明（PDF）
`guide/make_figs7.py` で図を作り、`node topdf.js guide.html guide.pdf`。2ページに収める。
