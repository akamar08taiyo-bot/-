# 【異論は認める】最強打線ラップ 制作ワークフロー

約2分の野球ラップ動画を、毎回同じ手順で作るための仕組みです。
1本の曲で 1番〜9番、代打、先発、中継ぎ、抑えの13人を紹介します。

## 9つの部署と担当

| # | 部署 | やること | 使うもの / 成果物 |
|---|------|----------|-------------------|
| 1 | 企画 | テーマを決める(球団歴代、平成、令和、無冠、ロマン など)。タイトルは「【異論は認める】〇〇最強打線 …」の形 | `episodes/NNN-xxx/episode.json` の `title` / `short_title` |
| 2 | リサーチ | 候補選手を集めて、13枠のオーダーを組む。見ている人がコメントしたくなる「ちょっと議論になる人選」を1〜2人入れる | `episode.json` の `slots` |
| 3 | ファクトチェック | 各選手の成績3行を公開資料で確認し、出典URLを残す | `episode.json` の `sources` |
| 4 | 作詞 | 下の型に沿って書く。選手名はひらがなで書く(読み間違い防止) | `lyrics.txt` |
| 5 | 音楽制作 | Sunoで生成(1回で2テイク)。スタイル文は下に記載 | Suno の clip id → `episode.json` の `suno.clip_ids` |
| 6 | 品質管理 | 2テイクを `audio-listen` で採点する。抜け、噛み、イントロの長さ、終わり方を見る。良い方を選ぶ。歌詞の時刻を `audio-lyrics-alignment` で取る | `suno.selected`, `alignment.json` |
| 7 | 映像制作 | 打順カード、オーダー表、歌詞字幕つきの1920x1080動画を自動で作る | `tools/render_video.py` → `video.mp4` |
| 8 | サムネ・メタデータ | サムネイル(自動生成)、説明文、タグ、カテゴリ | `thumbnail.jpg`, `episode.json` の `youtube` |
| 9 | 投稿・分析 | vidIQ 経由で YouTube に下書きを作る。確認してから公開する。公開後は再生数とコメントを次の企画に回す | vidIQ `video_upload` → `social_post_draft_create` → `social_post_publish` |

## 歌詞の型

```
[Chorus]   4行(テーマ紹介。曲の頭からいきなりラップ)
[Verse 1]  1〜4番(各3行:「N番 守備 なまえ」+ 成績2行)
[Verse 2]  5〜8番
[Verse 3]  9番、代打、先発、中継ぎ、抑え
[Outro]    2行(最後は「異論は 認める コメントで 待ってる」)
```

- 打者の行頭は必ず「〇番 守備位置」にします。動画のカードはこの言葉の歌われた時刻で切り替わります。
- 投手は「代打」「先発」「中継ぎ」「抑え(は)」で始めます。
- 数字は漢数字で書きます(例:「四十七本 百四十四 打点」)。

## Suno スタイル文(テンプレート)

```
No intro, no ad-libs, no count-in. The rap starts on the very first beat: the chorus itself is fast rap, not sung. Japanese fast rap at 140 BPM, steady clear flow locked to the beat, fast but never rushed, no mumbling or slurring, deep low-pitched male rapper with crisp articulation, every Japanese syllable easy to understand, a short breath at the end of each line, simple tight rhymes, lead vocal loud, upfront and dry, sparse beat that leaves space for the voice, punchy drums, deep 808 bass kept under the vocal, occasional stadium trumpet stabs and a roaring {チームカラー}-clad crowd only between lines, the rap starts immediately on the first beat, no instrumental intro, no build-up, total length about 2 minutes, no repeated choruses, the song ends right after the last line
```

## 1本を作る手順

1. `episodes/NNN-テーマ/` を作り、`episode.json` と `lyrics.txt` を001にならって書く(部署1〜4)。
2. Suno で生成する(部署5)。clip id を `episode.json` に記録する。
3. `audio-listen` で採点して1本選ぶ。`audio-lyrics-alignment` の結果を `alignment.json` に保存する(部署6)。
4. Suno から mp3 を取得する(ダウンロードクレジットを1つ使う)。
5. 動画を作る(部署7・8):
   ```
   python3 tools/render_video.py \
     --episode episodes/NNN/episode.json \
     --audio song.mp3 \
     --lyrics episodes/NNN/lyrics.txt \
     --alignment episodes/NNN/alignment.json \
     --out out/NNN
   ```
   出力:`video.mp4`, `thumbnail.jpg`, `preview_card.png`, `lyrics.ass`, `timing.json`
6. 投稿する(部署9):アップロード → 下書き(公開範囲を決める)→ 内容を確認 → 公開。

## ゲーム風・中継風の動画(render_spirits.py)

`tools/render_spirits.py` は、野球ゲームのスタメン発表画面をイメージした独自デザインで動画を作ります。打順の切り替わりは自然な流れで動きます。

- **画像なし(オーダー画面モード)**
  - 左に打順表を出し、ハイライトが打順に合わせて滑らかに移動します。
  - 右の選手パネルはスライドで入れ替わり、能力ゲージ(ミート・パワー・走力・肩力・守備力・捕球、S〜G)が伸びます。
- **画像あり(中継モード)**
  - `episodes/<id>/images/01.jpg 02.jpg …`(打順の並び順)があると自動でこちらになります。00.jpg はタイトル背景で、無くても構いません。
  - リアルな写真の上に、テレビ中継風の打者バー(打順・名前・能力・実績)と「Next」(次の2人)を重ねます。
  - 写真はゆっくりパンし、選手が替わるときはクロスフェードで切り替わります。

能力値は `episode.json` の各 slot に書きます。これはゲーム風の独自評価で、公式データではありません。
- 野手 `"ab": [弾道, ミート, パワー, 走力, 肩力, 守備力, 捕球]`
- 投手 `"pit": [球速, コントロール, スタミナ]`

### リアル画像の作り方(映像制作部)

1. 画像プロンプト一覧を作ります。もとになるのは各 slot の `visual`(左打ち・右打ち、体格)と、エピソードの `uniform`(ユニフォームの色)です。
   ```
   python3 tools/make_image_prompts.py episodes/<id>/episode.json > episodes/<id>/image_prompts.md
   ```
2. Codex / ChatGPT などで1枚ずつ生成し、`images/NN.jpg` として保存します。
3. `render_spirits.py` で動画を作ります。

**ルール**
- 実在選手の顔は描きません。顔は後ろ向き・ヘルメット・影で見えないようにします。
- 球団ロゴ、文字、背番号、ゲームのロゴやHUDは入れません。
- 写真の上に重ねるHUD(中継風の表示)は、すべて独自デザインです。

## 必要な環境

- Python 3 + Pillow、ffmpeg(libass 入り)
- フォント:Noto Sans CJK JP(`apt-get install fonts-noto-cjk`)

## 注意

- 説明文には「AI生成音楽(Suno)」と明記する。
- 成績は公開資料で確認する。誤りの指摘をコメントでもらえるよう、説明文に一文入れておく。
- 選手の写真は使わない(肖像権)。カードは文字とチームカラーだけで作る。
