# mbti-channel

16タイプ・心理・人間関係のYouTubeチャンネル「心に理由がある。」（仮称）の、企画と動画制作のフォルダです。
既存のアプリ（リポジトリ直下）とは別のプロジェクトです。既存アプリに影響しないよう、直下の2ファイルに1行ずつだけ足しています（`tsconfig.json`＝型チェックの対象から外す、`src/index.css`＝CSS生成の対象から外す）。既存アプリのビルド結果は変わりません。

## まず見るもの

- `deliverables/00_最初に読む.md` … 納品物の一覧と、次にやること
- `deliverables/docs/01_企画書.md` … チャンネルの企画（8項目）
- `deliverables/ep03/` … 第3話【物語で見る】察してほしい度ランキング（第2話を物語で作り直した版。横長の本編＋縦の切り抜き3本）
- `deliverables/ep04/` … 第4話【物語で見る】「なんでもいい」言っちゃう度ランキング（企画書の投稿順2番目。第3話と同じ作り）
- `deliverables/ep04b/` … 第4話の作り直し「友達とごはん、注文がなかなか決まらないタイプTOP5」（口では／心の声を並べる。動きは控えめ。ショート2本）
- `deliverables/ep02/` … 第2話「察してほしい度ランキング」（横長の本編＋縦の切り抜き3本）
- `deliverables/short01/` … 1本目の動画・表紙・字幕・投稿用テキスト・検査結果

## フォルダの中身

```
deliverables/        納品物（動画・画像・文書）
src/
  Root.tsx           書き出せる動画・画像の一覧（Short01 / Banner）
  lib/brand.ts       チャンネル名・色・フォント・16タイプの呼び名と色
  lib/chars.tsx      キャラクター画像の切り出し
  components/        吹き出しなどの部品
  shorts/short01/    1本目（Short01.tsx＝画面、script.json＝台本、timeline.json＝時刻）
  shorts/_drafts/    使わなかった試作の台本
  episodes/parts.tsx エピソードで使い回す部品（舞台・白フチのキャラとその動き〔moveOf：話す・跳ねる・回る・震える・拍〕・吹き出し・明朝体の大きな字・王冠など）
  episodes/ep01/     第1話の試作（「言ってくれたらやるよ」への返し。ご意見を受けて第2話に作り直し、納品していない。音は Git に入れていないので、書き出すときは先に python3 tools/build_ep.py ep01）
  episodes/ep02/     第2話（Ep02.tsx＝画面、script.json＝台本、timeline.*.json＝時刻）
  episodes/ep03/     第3話＝第2話の物語版（Ep03.tsx＝画面〔物語の場面・心の声〕、Scenery.tsx＝紅葉の公園とおうちの背景を図形で描く、script.json＝台本）
  episodes/ep04/     第4話＝「なんでもいい」言っちゃう度（Ep04.tsx は Ep03.tsx と同じ作りで、画面の言葉・サムネイル・ワンポイントの2人がちがう。背景は ep03/Scenery.tsx を使う）
  episodes/ep04b/    第4話の作り直し（Ep04b.tsx は Ep04.tsx をもとに、動きを控えめにし、ランキングに心の声のふきだしを足したもの。背景は Cafe.tsx）
  kit/Banner.tsx     チャンネルのバナー
tools/
  build_audio.py     台本 → 声・BGM・効果音・字幕・時刻
  qa_audio.py        声がBGMにうもれていないかを数値で調べる
  prep_chars.py      キャラクター画像の背景を抜いて、顔の位置を調べる
  qa_stills.sh       確認用の静止画を書き出す
  qa_sheet.py        静止画を並べて、YouTubeの安全な範囲の枠を重ねる
  prep_outline.py    キャラクター80枚（16タイプ×5ポーズ）に白フチをつける → public/chars_o/
  voicevox.py        VOICEVOX ENGINE に読ませる（アクセント・間・強調の指定）
  build_ep.py        第1話の音（声・BGM・効果音・字幕・時刻）。声と楽器の部品は第2話も使う
  build_rank.py      第2話・第3話（ランキング）の音。ドラムロール・ヒントの音・発表の「ジャン」。第3話の物語の場面（kind: story）と心の声（fx: inner：少し響く声と「ピン、ピン」）にも対応
  make_script_ep03.py 第3話の台本 script.json を作る（声と順位は第2話から引き継ぐ）
  make_script_ep04.py 第4話の台本 script.json を作る（声と、タイプ名の読み上げは第2話から引き継ぐ）
  make_script_ep04b.py 第4話の作り直しの台本（TOP5・口で言うこと L_ と心の声 I_）
  qa_voice.py        声の抑揚・速さ・大きさと、機械の聞き取りを行ごとに測る
  qa_stills_ep.sh    エピソードの静止画を秒で書き出す
  render_ep.sh       エピソードの動画をまとめて書き出す
  qa_ep.py           書き出した MP4 の検査（全コマのデコード・音量・つぶれ・字幕・聞き取り）
  post_text_ep.py    題名・説明欄・チャプター・声のクレジットを台本から作る
public/              画像・音声（下の「素材について」を参照）
```

## 作り直すとき

必要なもの：Node.js 20以上、Python 3（numpy / scipy / Pillow / soundfile / pyloudnorm）、ffmpeg、VOICEVOX ENGINE（声を作り直すときだけ）。

```bash
npm install

# 1) 台本を直す
#    src/shorts/short01/script.json

# 2) 声・BGM・効果音・字幕・時刻を作る（VOICEVOX ENGINE を 127.0.0.1:50021 で起動しておく）
python3 tools/build_audio.py short01
#    声がBGMにうもれていないかを確かめる（全行が ○ になること）
python3 tools/qa_audio.py short01

# 3) 確認用の静止画（秒を指定）
npx remotion bundle --out-dir=out/_bundle
tools/qa_stills.sh check 3.3 14.3 50.6

# 4) 書き出し
npx remotion render out/_bundle Short01 out/short01/short01_final.mp4 \
  --codec=h264 --crf=18 --image-format=png --pixel-format=yuv420p \
  --color-space=bt709 --audio-bitrate=192k

# バナー
npx remotion still out/_bundle Banner out/banner.png --image-format=png
```

- 画面の動きは、すべて `timeline.json`（声の時刻）を見て決まります。台本を直して 2) をやり直せば、絵も字幕も合います。
- 台本が変わっていない行の声は作り直しません（`public/voice/` に保存）。
- BGMの大きさは、台本に `"mix": {"duckDb": -20}` のように書くと動画ごとに変えられます（声がある間にBGMを下げる量。0に近いほどBGMが大きい）。変えたら `tools/qa_audio.py` で確かめます。
- チャンネル名を変えるときは `src/lib/brand.ts` の `CHANNEL` だけ直します。

## エピソード（第2話）を作り直すとき

```bash
# 1) 台本を直す: src/episodes/ep02/script.json（声の指示・画面の文・並び）
# 2) 声・BGM・効果音・字幕・時刻（VOICEVOX ENGINE を 127.0.0.1:50021 で起動しておく）
python3 tools/build_rank.py ep02
python3 tools/qa_voice.py ep02            # 抑揚・速さ・聞き取り（VOSK_MODEL を指定すると機械で聞き取る）
# 3) 静止画で確認 → 書き出し
npx remotion bundle --out-dir=out/_bundle
tools/qa_stills_ep.sh Ep02Wide w 15.0 104.0 143.6
tools/render_ep.sh ep02                   # out/ep02/wide.mp4, short1〜3.mp4
npx remotion still out/_bundle Ep02Thumb out/ep02/thumb.png
# 4) 検査と投稿用テキスト
python3 tools/qa_ep.py ep02
python3 tools/post_text_ep.py ep02
```

- 順位・ヒント・相性の相手は `script.json` の `rank` と `programs` で決まります。画面はそれを読むだけです。
- 発表の瞬間（シルエットに色がつく時刻）は、タイプ名を呼ぶ声の始まりです。秒は書いていません。

## 第3話（物語版）を作り直すとき

```bash
python3 tools/make_script_ep03.py         # 台本（物語のセリフ・ランキングのセリフ）は、このファイルの中を直す
python3 tools/build_rank.py ep03          # VOICEVOX ENGINE を起動しておく
tools/render_ep.sh ep03 short1 short2 short3   # out/ep03/short1〜3.mp4
CRF=20 tools/render_ep.sh ep03 wide       # 本編は CRF 18 だと100MBを超えるので 20 で（リポジトリの上限）
npx remotion still out/_bundle Ep03Thumb out/ep03/thumb.png
python3 tools/qa_ep.py ep03
python3 tools/post_text_ep.py ep03
```

- 物語の場面は `script.json` の `kind: "story"` の区切りで、登場するキャラ（`cast`：位置・ポーズ・歩く先）、セリフごとのポーズ（`act`）、頭の上の「！」「♪」（`marks`）、昼・夕方（`time`）、ベンチ（`bench`）を決めます。
- 心の声の行は `"fx": "inner"`。画面では点線の吹き出しになり、ほかの人が暗くなります。

## 第4話を作り直すとき

```bash
python3 tools/make_script_ep04.py         # 台本はこのファイルの中を直す
python3 tools/build_rank.py ep04          # VOICEVOX ENGINE を起動しておく。読み（public/voice/ep04/<行>.json の said）を確認
tools/render_ep.sh ep04 short1 short2 short3
CRF=20 tools/render_ep.sh ep04 wide
npx remotion still out/_bundle Ep04Thumb out/ep04/thumb.png
python3 tools/qa_ep.py ep04
python3 tools/post_text_ep.py ep04
```

- 物語の区間の先頭の行に `"pre": 秒` を書くと、声の前に間をとれます（歩いて登場する姿を見せるとき）。
- 「なんでもいい」は画面の改行で切らないようにしています（Ep04.tsx の `KEEP`）。

## 第4話（作り直し・ep04b）を作り直すとき

```bash
python3 tools/make_script_ep04b.py        # 台本はこのファイルの中を直す
python3 tools/build_rank.py ep04b         # VOICEVOX ENGINE を起動しておく
tools/render_ep.sh ep04b short1 short2
CRF=20 tools/render_ep.sh ep04b wide
npx remotion still out/_bundle Ep04bThumb out/ep04b/thumb.png
python3 tools/qa_ep.py ep04b
python3 tools/post_text_ep.py ep04b
```

- キャラクターの動きは Ep04b.tsx の中の `moveParts`（話すあいだ1.5%大きくなるだけ）と `hopIn`（ふわっと出るだけ）。共通の parts.tsx の大きな動きは使っていません。
- ランキングの区間は「第○位 →（ヒント）→ タイプ名 → 口で言うこと（L_）→ 心の声（I_）」の順です。

## 2本目を作るとき

1. `src/shorts/short01/` を `short02/` として写し、`script.json` の寸劇・16行・結びを書き替える。
2. 寸劇の吹き出しの位置（`Short01.tsx` の `ArtBubbles`）と、使う絵（`SHOTS`）を場面に合わせる。
3. `src/Root.tsx` に `Short02` を足す。
4. 上の 2)〜4) を実行し、`deliverables/docs/01_企画書.md` の5章の検査をする。

## 素材について

- **キャラクター画像・夫婦の絵**：Codexで作成した素材（Googleドライブ）から用意したもの。
  - `tools/prep_chars.py` が背景を抜き、`public/chars/` と `src/data/chars.json` を作ります。
  - 16タイプ中15タイプは、ドライブのサムネイルを拡大した画像です（元の zip が接続の上限を超えたため）。元画像があれば `--orig <フォルダ>` で差し替えられます。
- **白フチつきのキャラクター**：`tools/prep_outline.py` が `public/chars_o/` と `src/data/chars_o.json` を作ります（第1話・第2話で使用）。
- **声**：VOICEVOX。クレジット表記が必要です（`deliverables/short01/投稿用テキスト.md`、第2話は `deliverables/ep02/投稿用テキスト.md`）。
- **BGM・効果音**：`tools/build_audio.py` が数式から合成。外部の音源は使っていません。
- **フォント**：Zen Maru Gothic／Zen Old Mincho／Klee One（SIL Open Font License 1.1）。

画像・動画・完成音声は、このリポジトリに入っています（リポジトリは公開設定）。

声だけの音声（`public/voice/` の行ごとの声と、`deliverables/short01/stems/voice.flac`）は入れていません。各キャラクターの利用規約の詳細を確認できていないためです。映像の書き出しは `public/audio/` の完成音声だけで足ります。音を作り直すときは、VOICEVOX ENGINE を起動して `tools/build_audio.py` を実行すると、行ごとの声から作り直されます（別に渡した素材の zip を `public/` に戻しても同じです）。

音声のクレジット：VOICEVOX:玄野武宏、VOICEVOX:冥鳴ひまり、VOICEVOX:九州そら、VOICEVOX:雀松朱司、VOICEVOX:暁記ミタマ、VOICEVOX:夜語トバリ、VOICEVOX:黒沢冴白、VOICEVOX:東北イタコ、VOICEVOX:春歌ナナ、VOICEVOX:剣崎雌雄、VOICEVOX:小夜/SAYO、VOICEVOX:離途

## 決まりごと

- YouTubeへの公開・予約は、指示があるまで行わない。
- タイプで人や相性を決めつけない。画面と説明欄に「創作例」と書く。
- 相手の気持ちを断定しない。悩みを診断名や病気と結びつけない。
- 無料チャットの案内は、無料で使えることを確認してから入れる。
