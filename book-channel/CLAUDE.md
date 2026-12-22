# 本の検証チャンネル「この本、現場で効く？」

作り方は `book-channel-studio`、進め方は `video-control-tower` の司令塔。進行表は `board.json`、使った型の台帳は `ledger.json`。

## 決まり
- 細かい確認はしない。追加のお金がかかる時と、公開する時だけ本人に聞く
- 台本OK・公開OKは、本人の返事の言葉がある時だけ進める
- 置き場所のリポジトリは誰でも見られる。公開前の動画と台本は、本人の返事なしに push しない

## いまの場所
1. 二択ショート1本目: 声入りで完成（`ep001_kirawareru/out/ep001_short01.mp4`）。公開はまだ
2. 本編の台本 第3稿: 本人の「台本OK」待ち（`ep001_kirawareru/review.html`）
3. 台本OKの次: 本編の声 → 絵 → サムネ・概要欄 → 検品 → 最終確認。声は1回20クレジット以上なので先に聞く

## ショートの作り直し
`ep001_kirawareru/short01/` で `npm i`、`python3 audio.py mix`、`node render.js video`、`sh finish.sh` の順（tmp/ が要る）
