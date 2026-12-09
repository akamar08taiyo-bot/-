# 最強打線ラップ 制作の仕組み

野球ラップ動画を、毎回同じ手順と品質で作るための仕組みです。1本で、1番〜9番、代打、先発、中継ぎ、抑えの13人を紹介します。

**いまの形(2026-12-09 から)**:縦長のYouTubeショート(1080x1920、約1分40秒)。絵は、画像生成AIで作るデフォルメの選手フィギュア。打順の一覧は見せず、名前が歌われるまで、だれか分からない作り。特殊能力は、強みと弱点の両方。

手順は3つのスキルに分けてあります(`.claude/skills/`)。

| スキル | 役目 | いつ使う |
|---|---|---|
| `dasen-kaigi` | 制作前会議。11の担当で、テーマ・人選・つかみ・絵の方向・特殊能力・権利を決め、議事録とGO判定を出す | 作り始める前に必ず。方向を変えるときも |
| `dasen-rap` | 全体の進行。回のデータ、作詞、Sunoで曲、採点、概要欄、YouTubeの下書き、公開、振り返り | GOのあと |
| `dasen-real` | 映像。選手の絵の指示文、生成と検品、切り抜き、縦長の動画の書き出し | 映像の工程 |

## 流れ

```
会議(dasen-kaigi)→ GO ─┐                                   依頼者の確認①
  回のデータ → 作詞 → 曲(Suno)→ 採点・時刻合わせ・切る秒
  → 映像(dasen-real:絵の指示文 → 見本 ─┐                  依頼者の確認②(絵柄と似せ方)
        → 量産 → 検品 → 動画)
  → 概要欄 → 完成の検品 → YouTubeの下書き ─┐                依頼者の確認③(公開の可否)
  → 公開 → 振り返り
```

## フォルダ

```
CLAUDE.md                        利用制限で止まったときの再開の決まり
baseball-rap/
  NOW.md                         いまの作業の現在地(長い作業のあいだ、区切りごとに書きかえる)
  kaigi/000-series-kickoff.md    シリーズ全体の決めごと(1b が最新)
  episodes/<番号>-<名前>/
    kaigi.md           その回の議事録(方向が変わったら、新しい版を上に足す)
    episode.json       打線、成績、特殊能力、評価、色、絵の指示、タイトル、概要欄
    lyrics.txt         歌詞
    alignment.json     歌詞の時刻
    sprites.json       選手の絵の進行表
    sprite-prompts.md  絵の指示文(人が読む用)
    sprites_src/       できた絵(緑の背景)      sprites/  切り抜いた絵
  out/<id>/            完成した動画(リポジトリには入れない)
.claude/skills/dasen-real/scripts/
  plan_sprites.py      絵の指示文(episode.json → sprites.json、sprite-prompts.md)
  gen_images.py        絵の生成(Codex)・取り込み・自動検品・合否の記録(--plan sprites.json)
  sprite.py            緑の背景の切り抜き、一覧、試験用の仮の絵
  render_shorts.py     縦長の動画の書き出し(1080x1920)
  gfx.py render_chara.py render_video.py   共通の部品(時刻割り、文字、効果)
  (旧方式)plan_shots.py render_spirits.py make_thumbnail.py chara.py
```

## よく使う命令

```
S=.claude/skills/dasen-real/scripts
E=baseball-rap/episodes/<id>

python3 $S/plan_sprites.py $E                                             # 絵の指示文
python3 $S/gen_images.py gen $E --plan sprites.json --only ref            # 自宅PCのCodexで、基準の絵
python3 $S/gen_images.py gen $E --plan sprites.json --only 03a,07a,13a    # 見本3人
python3 $S/gen_images.py gen $E --plan sprites.json                       # 残り(基準 → a → b → c)
python3 $S/gen_images.py ingest $E --plan sprites.json --from <フォルダ>   # ChatGPTなどで作った絵を取り込む
python3 $S/gen_images.py check  $E --plan sprites.json                    # 自動検品と一覧(check/sprites.jpg)
python3 $S/gen_images.py approve $E --plan sprites.json --only 03a,03b,03c
python3 $S/gen_images.py reject  $E --plan sprites.json --only 07b --reason "バットが2本"
python3 $S/fetch_fonts.py                                                  # フォント(初回)
python3 $S/render_shorts.py --episode-dir $E --audio <曲> --out baseball-rap/out/<id> --jobs 4
python3 $S/render_shorts.py --episode-dir $E --duration 101 --out <確認用> --stills 9.6,12.3   # コマだけ見る
```

## 守ること

- 会議でGOが出るまで、曲も絵も作らない。
- YouTubeへの公開は、依頼者が完成した動画を見て「公開して」と言ってから。
- 追加課金なし(有料クレジットを買わない。従量課金のAPIを使わない)。利用上限に当たったら止まり、解除のあと続きから。
- 成績と、特殊能力の根拠は、確認できたものだけを使う。
- 1曲の歌として完成させる。0秒目から歌い出す。サビが同じ言葉で戻り、最後のサビで終わる。
- 動画・歌詞・概要欄に「コメントで教えてください」などの呼びかけを入れない。
- 打順の一覧を見せない。次の打者が分かるものを出さない。
- 選手の特徴はとらえる(構え・体つき・髪・ひげ・色・背番号)。写真は使わない。
- 既存のゲームのキャラ・画面・ロゴを写さない。絵に、球団ロゴ・球団名・文字を入れない。題・概要欄・タグにゲーム名や「公式」と書かない。
- 特殊能力と評価は「成績をもとにした独自評価(非公式)」と、画面と概要欄に書く。
- できていないことを、できたと言わない。

## 必要な環境

- Python 3、Pillow、numpy、ffmpeg
- フォント:`python3 fetch_fonts.py` で取る(Dela Gothic One ほか5個。SIL Open Font License。Windows は `python`)。それに加えて、OSの日本語ゴシック体が要る(小さい字と、表示用の書体に無い字に使う。Linux=Noto Sans CJK、Windows=游ゴシック/メイリオ、Mac=ヒラギノを道具が探す。Windows・Macでは未実行)
- そろっているかは `python3 .claude/skills/dasen-real/scripts/check_env.py` で分かる(何も入れない・何も変えない)
- 絵の生成:Codex CLI(ChatGPTログイン)またはChatGPT。クラウドのセッションにはCodexが無いので、自宅PCをRemote Controlでつないで動かす。

## 今の状況(2026-12-09)

| 回 | テーマ | 状況 |
|---|---|---|
| 001 | 中日ドラゴンズ歴代最強打線 | 横長・能力カードの旧版の動画あり。YouTubeは下書き(未公開) |
| 002 | 2000年以降生まれ最強打線 | 同上 |
| 003 | 井口ジャパン 応援歌ラップ | 同上 |
| 004 | サッカー日本代表 応援歌ラップ | 同上 |
| 005 | 1995年以降 巧打の最強打線 | 曲はテイクDを選定(**依頼者の試聴待ち**。AIの採点と時刻合わせだけで選んだ)。縦長の動画の道具と、13人の絵の指示文(40枚ぶん)まで。仮の絵・音なしの試作(通し)を依頼者に送った(12-09)。**本物の絵はまだ無い(自宅PCの接続待ち)**。曲の音声ファイルもまだ(ダウンロードは依頼者に聞いてから) |

- 001〜004 の下書きは旧版(横長、打順表つき、一部は文字が切れている)。新しい形に作り直すかどうかは、依頼者と決める。
- 選手フィギュアの絵を使った動画は、まだ1本も完成していない(Codexでの絵の生成が未検証)。くわしい現在地は `NOW.md`。
