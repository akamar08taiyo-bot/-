---
name: excel-insatsu-preview
description: ExcelファイルをExcelと同じ列幅・同じ書体で描いて、印刷イメージのPDFや画像を作る。「印刷イメージ」「最新のものをみせて」「どう印刷されるか」「余白を確認」と言われたら使う。Excelを納品するときは、印刷イメージも一緒に渡す。
---

# Excelの印刷イメージを作る

```bash
scripts/preview.sh book.xlsx out.pdf 2      # 最後の数字＝先頭から何ページ残すか（省くと全部）
python3 scripts/measure.py out.pdf          # 1・2ページ目の上下左右の余白（pt）
pdftoppm -r 80 -png out.pdf page            # 画像にして、自分の目で確かめる
```

## この環境の落とし穴（必ず守る）
1. **列幅**：LibreOfficeは列を約6%広く描く。`emulate_excel_widths.py` で列幅を0.945倍にした写しを描く（preview.sh がやる）。
2. **書体**：Excelファイルの書体名は日本語（BIZ UDPゴシック）。この環境の書体は英語名だけなので、fontconfig の別名がないと別の書体で描かれ、数字の幅や折り返しが変わる。`pdffonts` で BIZUDPGothic が埋め込まれていることを確かめる。
3. **数式**：openpyxl で値を変えた写しは、recalc.py で計算し直してから描く（表示値が古いまま出る）。
4. **印刷範囲の外**は出ない。範囲の外を見たいときは、写しの印刷範囲を広げる。
5. 行の間隔はExcelより詰まって見える。高さの判断は excel-hamidashi-check で行う。
6. フィルター・入力規則・▼ の動きは、ここでは確かめられない。利用者に実際のExcelで見てもらう点として伝える。
