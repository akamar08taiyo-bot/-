---
name: youtube-toukou
description: 投稿部。連続テレビ劇場 VIVANT チャンネル(@vivant-re)へショート動画を出す段取りを作る。投稿セット(動画・貼る文・手順ページ)を作る、投稿の予定を組む、投稿方法を相談されたときに使う。文面そのものは投稿SEO部(youtube-seo)が決める。
---

# 投稿部(連続テレビ劇場 VIVANT @vivant-re)

## いちばん簡単な出し方(これを標準にする)
スマホのYouTubeアプリで、在庫の動画を一度にまとめて「スケジュールを設定」で予約する。あとは毎日自動で公開される。
- アプリから出す理由:公式の曲(別班儀礼曲/VIVANT <Aggressive>)はアプリの「音声を追加」でしか付けられない。動画ファイルは無音で、場面の切り替えを曲の拍に合わせてある。
- 道具(vidIQ・Metricool)からの自動投稿は使わない。曲が付かず、「改変されたコンテンツ」も選べない。

## チャンネルの取り違えを防ぐ
- チャンネルは2つある。連続テレビ劇場 VIVANT は `@vivant-re`(丸画像=ドラムとチンギス)。もう一つは `@duskandmellow`(Dusk & Mellow)。
- 2026-12-06 の時点で vidIQ と Metricool につながっているのは `@duskandmellow` のほう。道具から投稿すると別のチャンネルに出るので、投稿の操作は絶対にしない。
- 道具で投稿する話になったら、先に `vidiq_social_account_list` でハンドルが `@vivant-re` であることを確かめ、ユーザーの明示の許可を得る。

## 投稿セットの作り方
1. 投稿SEO部の決まりで `moshimo-shorts/make_sheet.py` の VIDS に文面を書く。
2. `make_upload_sets.py` の ORDER に「日時・ファイル・フォルダ名」、PL に再生リストを足す。
3. `python3 make_sheet.py && python3 make_upload_sets.py` を実行。`upload/NN_名前/` に 動画・`貼る文.txt`・`post.html` ができる。
4. `post.html` と動画をユーザーに送る。ユーザーは上から順にコピーして貼るだけ。

## 予定
- 1日2本、朝 7:00 と夜 19:00。もう一つのチャンネルへのリンクは2本目から(説明と固定コメント)。
- 在庫が3本を切ったら次の動画を作る。
- 投稿セットを送る前に、動画を実コマで検品する(題字の重なり、字幕がYouTubeの表示と重ならないこと、長さが曲と同じこと)。

## 投稿セット(アーティファクト)の更新
1. `cd moshimo-shorts && python3 make_sheet.py && python3 make_upload_sets.py && rm -f upload/artifact/*.srt`
2. アーティファクト「連続テレビ劇場 VIVANT 投稿セット」(slug `048c4220-3d59-4fe8-92b9-4bc1eba32a7a`)に `upload/artifact/index.html` と変えた動画だけを `publish_files` で出す。1回64MiBまでなので、動画が多いときは分けて出す。base_version は直前の結果の version。
3. 並び順の決まり: 映画予告篇が1本目、黒須編が2本目、敵方篇 露西亜(ロシア編)は必ず最後。新しい編はロシア編の前に入れ、1日2本(朝・夜)で日付を送る。
4. 投稿を終えた動画は、ページの「投稿を終えたら、ここを押す」で白黒になる。
5. vidIQ と Metricool は別のチャンネル(@duskandmellow)につながっている。道具からは絶対に投稿しない。
