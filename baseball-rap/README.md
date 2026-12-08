# 最強打線ラップ 制作の仕組み

約2分の野球ラップ動画を、毎回同じ手順と品質で作るための仕組みです。1本で、1番〜9番、代打、先発、中継ぎ、抑えの13人を紹介します。

手順は3つのスキルに分けてあります(`.claude/skills/`)。

| スキル | 役目 | いつ使う |
|---|---|---|
| `dasen-kaigi` | 制作前会議。11の担当で、テーマ・人選・つかみ・映像・権利を決め、議事録とGO判定を出す | 作り始める前に必ず |
| `dasen-rap` | 全体の進行。回のデータ、作詞、Sunoで曲、採点、サムネ・概要欄、YouTubeの下書き、公開、振り返り | GOのあと |
| `dasen-real` | リアルな映像。カット設計、画像の生成と検品、動画の書き出し | 映像の工程 |

## 流れ

```
会議(dasen-kaigi)→ GO ─┐                              依頼者の確認①
  回のデータ → 作詞 → 曲(Suno)→ 採点・時刻合わせ
  → 映像(dasen-real:カット設計 → 画像 → 検品 → 動画)
  → サムネ・概要欄 → 完成の検品 → YouTubeの下書き ─┐   依頼者の確認②
  → 公開 → 振り返り
```

## 部署

| # | 部署 | 成果物 |
|---|---|---|
| 1 | 企画部 | テーマ、選出基準 |
| 2 | リサーチ部 | 13枠の案、次点、議論枠 |
| 3 | ファクトチェック部 | 確認済みの事実、出典 |
| 4 | 作詞部 | `lyrics.txt` |
| 5 | 音楽制作部 | Sunoの曲 |
| 6 | 品質管理部 | 曲の採点、`alignment.json`、画像と動画の検品 |
| 7 | 映像制作部 | 画像、`video.mp4` |
| 8 | サムネ・メタデータ部 | `thumbnail.jpg`、タイトル、概要欄 |
| 9 | 投稿・分析部 | YouTubeの下書き、公開、振り返り |
| 10 | 法務・権利担当 | 判定、表示文 |
| 11 | 視聴者代表(反対役) | 指摘と対策 |

## フォルダ

```
baseball-rap/
  kaigi/000-series-kickoff.md    シリーズ全体の決めごと
  episodes/<番号>-<名前>/
    kaigi.md        その回の議事録
    episode.json    打線、成績、能力値、色、タイトル、概要欄
    lyrics.txt      歌詞
    alignment.json  歌詞の時刻
    shots.json      カットの一覧と状態
    prompts.md      画像のプロンプト(人が読む用)
    images/         合格した画像
  out/<id>/         完成した動画(リポジトリには入れない)
.claude/skills/dasen-real/scripts/
  plan_shots.py     カット設計(episode.json → shots.json、prompts.md)
  gen_images.py     画像の生成(Codex)・取り込み・自動検品・合否の記録
  render_spirits.py 動画の書き出し(打順表+動く映像、2560x1440)
  make_thumbnail.py 打順表型のサムネイル(4番だけ「???」、名前の右に決め手の数字)
  render_video.py   共通の部品と、文字だけの簡単な版
```

## よく使う命令

```
S=.claude/skills/dasen-real/scripts
E=baseball-rap/episodes/<id>

python3 $S/plan_shots.py $E/episode.json --shots 3          # カット設計(--faces show / shade / hide)
python3 $S/gen_images.py gen $E --max 5                     # 自宅PCのCodexで画像を作る
python3 $S/gen_images.py ingest $E --from <フォルダ>         # ChatGPTなどで作った画像を取り込む
python3 $S/gen_images.py check $E                           # 自動検品と一覧シート
python3 $S/gen_images.py approve $E --only 01,01_2,01_3     # 目視で合格
python3 $S/gen_images.py reject  $E --only 04_2 --reason "バットが2本"
python3 $S/render_spirits.py --episode $E/episode.json --audio <曲> \
    --lyrics $E/lyrics.txt --alignment $E/alignment.json --out baseball-rap/out/<id>
python3 $S/make_thumbnail.py $E/episode.json --out baseball-rap/out/<id>/thumbnail.jpg   # 打順表型のサムネ
```

## 守ること

- 会議でGOが出るまで、曲も画像も作らない。
- YouTubeへの公開は、依頼者が完成した動画を見て「公開して」と言ってから。
- 追加課金なし(有料クレジットを買わない。従量課金のAPIを使わない)。
- 成績は、確認できたものだけを使う。
- 1曲の歌として完成させる。0秒目から歌い出す(付いた前奏は、動画の道具が自動で切る)。サビが同じ言葉で戻り、最後のサビで終わる。
- 動画の画面と歌詞に「コメントで教えてください」などの呼びかけを入れない。締めの画面は題に戻る。
- 実在の選手の写真を使わない。AIの画像は架空の人物にし、実在の選手に似せない。
- 画像に、球団ロゴ・文字・背番号・ゲームの画面を入れない。題・サムネ・タグに「プロスピ」「公式」と書かない。
- 画面に「AI生成イメージ・人物は架空」の注記を常に出す。YouTubeのAI開示は「はい」にする。

## 必要な環境

- Python 3、Pillow、ffmpeg(libass入り)
- フォント:Noto Sans CJK JP(`apt-get install fonts-noto-cjk`)
- 画像の生成:Codex CLI(ChatGPTログイン)またはChatGPT。クラウドのセッションにはCodexが無いので、自宅PCで動かす。

## 今の状況(2026-12-08)

| 回 | テーマ | 状況 |
|---|---|---|
| 001 | 中日ドラゴンズ歴代最強打線 | 能力カード版の動画あり。YouTubeは下書き(未公開) |
| 002 | 2000年以降生まれ最強打線 | 同上 |
| 003 | 井口ジャパン 応援歌ラップ | 同上 |
| 004 | サッカー日本代表 応援歌ラップ | 同上 |
| 005 | 1995年以降 巧打の最強打線 | 会議まで(議事録は `episodes/005-kouda-since-1995/kaigi.md`)。依頼者のGO待ち。曲・画像・動画はまだ作っていない |

001〜003の今の下書きは、一部の選手の能力カードで、成績の3行目が枠の下で切れている(001は10人、002は4人、003は2人。004は該当なし)。道具は修正済み。公開する前に、動画を作り直す。

本物の画像を使ったリアル映像版は、まだ1本も完成していない(Codexでの画像生成が未検証)。
