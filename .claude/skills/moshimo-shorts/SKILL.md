---
name: moshimo-shorts
description: 「もしも〇〇だったら」シリーズの縦長ショート動画(60秒・1080x1920)とサムネイルを作る。題材の作品を別の時代・作風に置き換える動画を、絵の用意から台本、描き出し、ナレーション、サムネまで一式作るときに使う。
---

# もしもシリーズ ショート動画の作り方

作業場所は `moshimo-shorts/`。全体の経緯と未解決事項は `moshimo-shorts/HANDOVER.md`、制作計画は `PLAN.md`、作品の内容メモは `RESEARCH.md` を先に読む。

## 1本を作る手順

1. **お題を決める**: 「もし〇〇(時代・作風)だったら?」。`PLAN.md` の一覧から選ぶか、利用者の指定に従う。
2. **絵を用意する**: 1:1 の絵を 6〜9 場面 × 2 テイク。作風を示す前置きを全場面で同じにする(例は下)。保存先は `assets/<お題>/s<番号><a|b>.jpg`。
3. **台本を書く**: `episodes/<名前>.json`。合計 60 秒前後。題字カード → 場面(1枚 3〜4.2 秒)→ 「つづく」カード。
4. **描き出す**: `cd moshimo-shorts && python3 make_short.py episodes/<名前>.json`
   - `out/<名前>.mp4`(無音)、`out/<名前>_thumb.jpg`(1280x720)、`out/<名前>_cover.jpg`(縦)ができる。
   - サムネだけ作り直すときは末尾に `thumb` を付ける。
5. **確認する**: `ffmpeg -ss <秒> -i out/<名前>.mp4 -frames:v 1 x.jpg` で数コマ抜き出して目で見る。字幕の切れ、題字の重なりを確かめる。
6. **音を付ける**: ナレーション(放送局のアナウンサー風)と主題歌を重ねる。`ffmpeg -i 動画 -i 音声 -c:v copy -c:a aac -shortest 出力`。

## 台本(JSON)の書式

- `style`: `"bw"`(白黒ブラウン管・ノイズ・走査線)か `"color"`(雪・走査線・白い切り替え光)、または `"vhs"`(80年代アニメのビデオ画質:色つき・色にじみ・走査線。題字や字幕の置き方は白黒版と同じ)。`vhs` では `title_glow`(題字のネオン縁取りの色)・`card_bg`・`card_line`・`card_col` で文字カードの色を決める。例: `episodes/anime80_movie_yokoku.json`
- `top`: 上の題名 2 行。`logo`: 下の大きな題字 `big` と副題 `sub`
- `timeline` の要素
  - 題字カード: `{"card":[上の行, 大きい行, 下の行], "dur":秒, "size":文字の大きさ}`
  - 場面: `{"img":パス, "cap":字幕, "dur":秒, "z0":開始倍率, "z1":終了倍率, "focus":[x,y], "action":true で揺れと集中線}`
  - 1 枚の絵を「引き」と「顔の寄り」(`z0` 1.9、`focus` を顔に)の 2 回使うと場面数を倍にできる
- `thumb`: `{"img":パス, "cover_t":縦サムネに使う秒, "lines":[[文字, 大きさ, [R,G,B]], ...]}`
- 高速カット版(予告の「激闘篇」など): `"speed":true` と `"cap_delay":0.08`。例: `episodes/anime80_gekitou.json`
  - 場面の長さは `"beats":拍の数` で書く(`dur` は置き場だけ)。切り替えはちょうどその拍の頭、最後の場面で `beat.total` に合わせる(`beatsync.py`)
  - 曲は「VIVANT <Aggressive>」(bpm160・1拍0.375秒=9コマ)。1カット1〜3拍、平均0.75秒前後。1枚の絵は引き・寄り・部分の3通りまで、同じ切り取りは2回使わない
  - 切り替えの頭で自動で寄って揺れる(表紙と止め絵は揺れない)。場面ごとに `flash`(撃った瞬間の白い光)、`shake`(揺れの大きさ)、`wipe`(ネオンの斜めワイプ。大きな区切り2〜3か所だけ)、`f1`(カメラを振る先の focus)、`action`(集中線)
  - 止め絵: `"freeze":[[明るい色],[暗い色]]` で0.4秒かけて色が抜けてひと色になる。問いかけの字幕を乗せる
  - 最後の札に `"cinema":true` で、札が劇場のスクリーンへ縮み、手前に客席の頭が並ぶ
  - 同じ字幕を続く場面に書くと、カットが変わっても出たまま(字幕ファイルも1行にまとまる)
  - 顔の寄りは、顔が枠の上から3分の1あたりに来るよう focus の y を顔より少し下にする(字幕が顔にかからない)

## 絵の指示文の前置き(実績のあるもの)

- 80年代の東京ハードボイルドアニメ(「シティハンター風」と頼まれたとき): `1980s Japanese TV anime cel animation frame, hand-painted cels over a painted background, clean bold ink outlines, airbrushed highlights, slightly faded 1980s broadcast colors, soft VHS look.` 絵は `assets/anime80/`。
- 90年代深夜アニメ: `1990s late-night TV anime screenshot, hand-painted cel animation, bold ink lines, heavy black shadows, gritty realistic gekiga-style character design, muted film colors, slight VHS grain.`
- 昭和のテレビ初期: `Frame from a late-1950s Japanese black-and-white television drama, monochrome, soft focus, heavy film grain, low contrast kinescope look, slight vignette.`
- 末尾に必ず `No text, no logos. Invented face, not based on any real person.` を付ける。

## 守ること
- 「〇〇風」と既存の作品名で頼まれたら、作風(時代・絵柄・画質)だけを借りる。その作品の登場人物・ロゴ・決めぜりふ・小道具・主題歌は使わず、題名やタグにもその作品名を入れない(YouTubeの誤解を招くメタデータに当たる)。

- 実在の俳優の顔には似せない。役どころ・服装・小道具・字幕で伝える。
- 作品の公式ロゴ・実際の映像・実際の音楽は使わない。音楽はオリジナルを作る。
- 画面に「非公式ファンメイド」と入れる。
- 時代に合わせて小道具を置き換えると面白くなる(スマホ→黒電話、四駆→ジープ)。
- ナレーションは です・ます調の報道口調。60 秒で 300〜330 字が目安。
- 有料のクレジットを使う操作(絵・曲・ダウンロード)は、残高と使う数を利用者に伝える。

## チャンネル「連続テレビ劇場 VIVANT」の決まり
- 登場人物・組織・国は原作の正式名称(`moshimo-shorts/channel/character_names.json`)。初めて出るときはフルネームに小さなふりがな(`{乃木憂助|のぎゆうすけ}`)、2回目からは名字だけ。提供(協賛)の札の当て字(御赤飯本舗・馬留加國際銀行・新思・劉銘軒)だけはそのまま残す。
- キャラ絵は昭和の白黒テレビ実写風で統一(`moshimo-shorts/assets/cast/`)。アイコン類は `python3 channel/make_cast.py` で再生成。
- 画像生成の残高が無いときは Figma の generate_image が使える(www.figma.com を環境の許可ホストに追加済み)。
- 画面は揺らさない(「ガタガタ動かしすぎて気分が悪くなる」と指摘あり)。手ぶれ・白フラッシュは禁止、動きはゆっくりしたズームと黒フェードのみ。ただし古いテレビの「映像の乱れ」(ノイズ・走査線・横ずれの線・まれな軽い縦流れ)は残す(ユーザー希望)。
- 題名も正式名称で「連続テレビ劇場 VIVANT」(ユーザー指示。当て字「美伴徒」はやめた)。題字の英字は筆文字だと崩れるので、`make_short.py` が英数字だけ活字ふう(YujiSyuku)で書く。題字カードの1行目は「連続テレビ劇場」。
- 最初の1秒がショートのサムネになる(ユーザー指摘)。タイムラインの先頭は必ず `{"img":..., "cover":["連続テレビ劇場","VIVANT","副題"], "dur":1.0}` の決め絵にし、提供カードはその次に置く。黒フェードや文字カードで始めない。

## 連続テレビ劇場 VIVANT の部署(スキル)
台本部 `bihanto-daihon` → 絵づくり部 `bihanto-e` → 描き出し(このスキル)→ 検品部 `bihanto-kenpin` → 投稿SEO部 `youtube-seo` → 投稿部 `youtube-toukou`

## Tier表ショート(make_tier.py)
- 使い方: `python3 make_tier.py episodes/tier_vivant.json`(moshimo-shorts/ で実行)。出力は out/<名前>.mp4・_cover.jpg・_thumb.jpg(無音・60秒・別班儀礼曲 126/0.32)。
- 素材は「空のボード」と「完成ボード」の2枚(同じ配置)。各カードの box は完成ボード上の座標で、発表したカードだけ切り抜いて空のボードに重ねる。
- 1枚ずつ: 拍の頭で大きく叩きつけ(白い光・揺れ・ランクの札)→ 半拍前(SSSは1拍前)に枠へ着地。SSSは先に影と「?」で3拍引っぱる。
- ボードは右のボタン列と下の題名の帯にかからない位置(x 70〜971・y 210〜1562)。字幕は出さず、名前はカードの文字で見せる(SRTには「Bランク 名前」)。

## 能力カード動画(make_cards.py、横長16:9の通常動画)
- 中身は `tools/gen_cards_json.py` の P(所属・戦闘/頭脳/諜報/精神/人望のS〜G・特殊能力の青/赤・一言)に書き、`python3 tools/gen_cards_json.py` → `python3 make_cards.py episodes/cards_vivant.json`。顔はTier表のボードのカードを切り抜く。
- 出来事は裏が取れたものだけ(2つ以上の記事で一致)。評価はチャンネルの独断と画面・説明に書く。特殊能力の名前は自作(既存ゲームの用語は使わない)。
- 3分を超えるので通常の動画。公式曲は付けられないので無音で渡し、投稿後に Studio のエディタでオーディオライブラリの曲を付ける。投稿手順は make_upload_sets.py の LONG 用(サムネ・チャプター入り)。
- Yuji Syuku に「〜」が無い(豆腐になる)。画面の文字に使わない。

## 能力カード ランク別ショート(make_cards.py の縦長、episodes/cards_B〜SSS.json)
- `python3 tools/gen_cards_json.py` が5分版と一緒に、ランクごとの縦長ショート(1080x1920・60秒)の設定も書き出す。`python3 make_cards.py episodes/cards_B.json` など。設定に `size` と `beat` があると縦長の描き方になり、切り替えは別班儀礼曲(126/0.32)の拍の頭。曲はYouTubeアプリで頭から付ける。
- 拍の数: 表紙3・提供3+3・ランクの札4・1人17拍(評価の文字・特殊能力・一言が1拍に1つずつ出る)。SSSは「?」の黒い札4拍+1人26拍(2拍ごと)+3人の扇10拍。締めは残り(1秒以上)。
- 置き場所: 顔 y230〜770、名前・所属・一言 y836/915/982、能力の板 y1034〜1552、棒は x930 まで(右のボタン列に入れない)、特殊能力は2段でも y1552 まで(はみ出すと止まる)。
- 「?」の札は顔も名札も見せない、まっ黒な札にする(暗くしただけだと名札の字が透けて見える)。
