---
name: tsukaikata-setsumei-pdf
description: Excelなどのファイルに添える「使い方の説明」PDFを作る。画面の見本を赤い枠と赤い文字で囲み、番号付きの手順で説明する。「説明文を添付」「使い方の説明」「囲みながら説明」「マニュアルを作って」と言われたら使う。
---

# 使い方の説明（PDF）を作る

利用者の好み：画面の見本を **赤い枠＋赤い札（①②③）** で囲む。文は短く、A4で2ページまで。

## 手順
1. 説明したい状態のファイルを作る（例：行橋営業所を選んだ状態）。値を変えたら recalc.py で計算し直す。
2. excel-insatsu-preview でPDFにし、`pdftoppm -r 150 -png` で画像にする。見せたい部分だけにしたいときは、写しの印刷範囲を変える。
3. `scripts/redmark.py` の `figure()` で枠・札・丸文字を付ける。場所は座標を決め打ちせず、`runs()`／`extent()` で色から探す。実例は `scripts/example_make_figs.py`。
4. HTML（実例 `scripts/example_guide.html`）に図を並べ、`node scripts/topdf.js "$PWD/guide.html" "$PWD/guide.pdf"` でPDFにする。
5. ページ数を確かめる（pypdf）。3ページになったら文を削る。画像にして目で見る。

## 気を付けること
- 札や丸文字が、見本の文字に重ならないこと。重なるときは、余白を足して外に置く（`ldx`、`dy`、`at="above"`）。
- 枠の線が見出しの文字を横切らないこと。見出しごと囲む。
- Excelの ▼ のボタンは画像に出ないので、`extras` で描き足す。
- ファイルの構成（タブ名・手順）を変えたら、説明も必ず直す。例の名前には「例です」と書く。
- 説明PDFの書体は BIZ UDPGothic（@font-face で `~/.local/share/fonts` を指す）。
