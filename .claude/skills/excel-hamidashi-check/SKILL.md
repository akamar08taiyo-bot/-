---
name: excel-hamidashi-check
description: Excelファイルの文字が枠（セル）からはみ出していないかを、実際のExcelの表示に合わせて測る。「はみ出していないか確認」「文字が切れていないか」「枠に収まっているか」と言われたら使う。Excelを納品する前の確認にも使う。
---

# Excelの文字のはみ出し確認

LibreOfficeの見た目だけで「はみ出していない」と言わない。LibreOfficeは列を約6%広く描くため、Excelでは、はみ出すことがある（過去に2回、見落とした）。

## 使い方
```bash
pip install openpyxl fonttools
python3 /mnt/skills/public/xlsx/scripts/recalc.py book.xlsx 90      # 先に計算し直す（数式の表示値を入れる）
python3 scripts/audit_overflow.py --exact book.xlsx                  # 実際のExcelに合う測り方
python3 scripts/audit_overflow.py --safe book.xlsx                   # 余裕を見た測り方
```
両方で「問題 0個」になるまで直す。出力の「余裕が少ないセル」も見る。

## 測り方
- 列の幅(px) = int(((256×幅+18)/256)×7)。セルの左右の余白4px、インデント1つ9px。
- 行の送り = max(文字の大きさ×1.24, 文字の大きさ+3.5) px（10.5ptで約17.3px。利用者のExcel画面で照合済み）。縦書きも1文字ごとにこの幅。
- 「縮小して全体を表示」のセルは、何ptまで縮むかを出す。
- 書体は BIZ UDPGothic の字幅で測る（`~/.local/share/fonts/BIZUDPGothic_400Regular.ttf`／`_700Bold.ttf`）。ほかの書体のファイルは、スクリプトの FONT を書き換える。

## 直し方
列を広げる／文言を短くする／改行の位置を決める／文字を小さくする／縮小表示にする。直したら、どこが、どれだけはみ出していたかを利用者に伝える。
