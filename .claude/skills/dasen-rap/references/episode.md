# 回のデータ(episode.json)とフォルダ

## フォルダの中身

```
baseball-rap/episodes/<番号>-<名前>/
  kaigi.md         制作前会議の議事録(dasen-kaigi)
  episode.json     打線、成績、能力値、色、タイトル、概要欄
  lyrics.txt       歌詞
  alignment.json   歌詞の時刻(Sunoの時刻合わせの結果)
  shots.json       カットの一覧と状態(dasen-real の plan_shots.py が作る)
  prompts.md       画像のプロンプト(人が読む用)
  images/          合格した画像(NN.png、NN_2.png …)
  clips/           動画の素材(あれば画像より優先)
  incoming/ rejected/ check/ logs/   画像づくりの作業用(リポジトリには入れない)
baseball-rap/out/<id>/
  video.mp4  thumbnail.jpg  lyrics.ass  timing.json   完成品(リポジトリには入れない)
```

番号は3けたの通し番号。名前は英数字とハイフン(例:`005-kouda-since-1995`)。

## episode.json の項目

ひな形は `assets/episode-template.json`。

### 全体
| 項目 | 必須 | 意味 |
|---|---|---|
| `id` | ○ | フォルダ名と同じ |
| `series` | | シリーズ名 |
| `title` | ○ | YouTubeのタイトル |
| `short_title` | ○ | 画面の題(`\n` で2行に分ける) |
| `title_sub` | | 題の下の小さい文(選んだ基準を1行で書く) |
| `team_color`、`accent_color` | ○ | 地の色と、強調の色(`#RRGGBB`)。球団が混ざる回は、どの球団でもない色にする |
| `badge` | | 左上の札の文字(省くと「異論は認める」) |
| `header_right` | | 右上の文字(省くと「スターティングオーダー」) |
| `thumbnail` | ○ | サムネの文字(`top`、`main`、`sub`) |
| `outro` | | 最後の画面の3行 |
| `outro_cue`、`outro_at` | | 最後の画面に切り替える歌詞の言葉、または秒 |
| `hide_until_turn` | | その打順が来るまで名前を「???」にする枠(例:`["4番","代打"]`) |
| `ability_note` | | 能力値の注記(概要欄用) |
| `sport` | | `"soccer"` でサッカー用の画像プロンプトになる |
| `suno` | | `clip_ids`、`selected`、`qa`、`made_on`(作った日)、`plan`(プランの名前) |
| `youtube` | ○ | `description`、`tags`、`category_id`、`draft_id`、公開後は `url` |
| `sources` | ○ | 成績の出典のURL |

映像の項目(`faces`、`uniform`、`layout`、`grade`、`ai_note`)は `dasen-real` の SKILL.md の表を見る。

### 選手(`slots` の1つ)
| 項目 | 必須 | 意味 |
|---|---|---|
| `label` | ○ | `1番`〜`9番`、`代打`、`先発`、`中継ぎ`、`抑え` |
| `cue` | ○ | 歌詞の中の切り替えの言葉(`一番`、`代打` など) |
| `cue_text` | | 切り替えの言葉を、歌詞のとおりに指定する(例:`代打 まえがわ`) |
| `pos`、`pos_full` | 打者は○ | 守備位置の1文字(`中`)と、歌詞での言い方(`センター`) |
| `name` | ○ | 画面に出す名前(球団の表記に合わせる) |
| `stats` | ○ | 画面に出す成績。3行まで。**確認済みの事実だけ** |
| `ab` | | 野手の能力値:[弾道(1〜4), ミート, パワー, 走力, 肩力, 守備力, 捕球](1〜100) |
| `pit` | | 投手の能力値:[球速km/h, コントロール, スタミナ] |
| `visual` | | 画像用:`hand`(L/R)、`build`(体格、英語)、`face`、`feat`、`action`、`uniform` |

## 能力値の付け方(独自の評価)
- 画面ではS〜Gのランクとゲージで出る。**公式のデータではない**ことを、画面と概要欄に書く。
- 成績と食い違わないようにする。目安:
  - ミート:首位打者・高打率の年がある選手は85以上。
  - パワー:本塁打王や40本の年がある選手は85以上。巧打者は50〜70。
  - 走力:盗塁王や30盗塁の年がある選手は78以上。
  - 守備力:ゴールデングラブの常連は85以上。
- 能力値は、画像の見せ場(本塁打、全力疾走、好守備、鋭い打球)の自動の選び方にも使われる。見せ場を決めたいときは `visual.feat` に書く。
- 選手を下げるための低い値(極端なG)を付けない。

## 色の決め方
- 球団の回:球団を連想する色(ロゴや書体は使わない)。
- 球団が混ざる回:濃い紺、深い緑、黒など、どの球団でもない落ち着いた色に、金や白の強調。
- ユニフォーム(`uniform`)は英語で、色だけを書く(例:`plain white jersey and pants with charcoal trim, charcoal helmet and cap`)。
