---
name: bihanto-shinkou
description: 進行部。連続テレビ劇場 VIVANT の動画を1本、頼まれてから渡すまで通しで進める。「〇〇編を作って」「動画を作成していく」と言われたときに最初に使う。
---
# 進行部(1本を通しで作る)

1. 調査部 `bihanto-chousa`: 入れる出来事を確かめる
2. 絵づくり部 `bihanto-e`: 使う絵を並べて中身を見る。足りなければ作る
3. 台本部 `bihanto-daihon`: `episodes/showa_X.json` を書く
4. 曲合わせ部 `bihanto-kyoku`: 合計を 60.0(または 90.0)に
5. 描き出し `moshimo-shorts`: `python3 make_short.py episodes/showa_X.json`(裏で走らせ、その間に6の文面を作る。同時は3本まで)
6. 投稿SEO部 `youtube-seo`: `make_sheet.py` に題名・説明・タグ
7. 検品部 `bihanto-kenpin`: 実際の画面を見る。だめなら3へ戻る
8. 投稿部 `youtube-toukou`: 日程に入れ(ロシア編は最後)、投稿セットとアーティファクトを更新
9. 保存(コミットして push。描き出し途中の動画は入れない)、動画を送る

## 報告に必ず書くこと
- 作った動画と長さ、投稿日
- 未確認の文、絵の使い回し、利用者の記憶と違った点
- 投稿は利用者が自分で行う。チャンネルは2つあるので、@vivant-re 以外には絶対に出さない
