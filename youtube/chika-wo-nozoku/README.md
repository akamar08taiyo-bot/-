# 地下をのぞく

足もとの地面を切って開き、地下のしくみを 3D の断面で見せる解説動画を、**コードだけで作る**ためのプロジェクトです。
撮影も、素材の購入もありません。3D の模型・カメラの動き・字幕・図・音楽・効果音まで、このフォルダの中身から作り直せます。

- チャンネルの設計と運営の決まり：[`docs/channel-plan.md`](docs/channel-plan.md)
- 話し方の決まり（台本・題名・説明欄の書き方）：[`docs/voice.md`](docs/voice.md)

## いまの状態

| もの | 状態 |
|---|---|
| 第1話「首都圏外郭放水路（地下神殿）」の冒頭 65秒 | 完成（3D・字幕・図・効果音・音楽つき、1920×1080） |
| 第1話の台本（全9分、62行） | 完成。[`script.md`](episodes/ep001-gaikaku/script.md) |
| 第1話の出典と事実確認 | 完成。[`sources.md`](episodes/ep001-gaikaku/sources.md)（公開前に人の目で読み合わせる項目つき） |
| 第1話の題名・サムネイル・説明欄・タグ | 完成。[`package.md`](episodes/ep001-gaikaku/package.md)、[`thumbnail.jpg`](episodes/ep001-gaikaku/thumbnail.jpg) |
| 第1話の本編（1〜8章の映像） | **まだ**。台本まで |
| 本番の声 | **まだ**。いまは仮の声（機械的な合成音声） |

## フォルダの中身

```
docs/                 チャンネルの設計、話し方の決まり
episodes/ep001-gaikaku/
  sources.md          出典と、使ってよい数字の一覧
  script.md           台本（冒頭の一言の検討、全章、尺の見積もり）
  package.md          題名・サムネイル・説明欄・タグ（貼るだけの形）
  thumbnail.jpg       サムネイル（1280×720）
src/
  ep001/
    lines.json        読み上げ原稿（1行ずつ。「｜」は字幕と演出の区切り）
    voice.json        各行の長さと区切りの時刻（声から自動で作る）
    layout.ts         3D 模型の寸法（公式の数字。模式化した所はコメントに明記）
    World.tsx         3D 模型（地上の街、断面、立坑、トンネル、調圧水槽、水）
    direct.ts         演出台本（何秒にカメラがどこにいて、何が起きるか）
    Hud.tsx           画面の文字と図（字幕、深さメーター、引き出し線、札）
    Stage.tsx         3D の舞台（カメラ・明かり・模型をまとめたもの）
    Opening.tsx       冒頭65秒の動画
    Thumb.tsx         サムネイル
    sfx.ts            効果音を鳴らす時刻
  world/ hud/ lib/    回をまたいで使い回す部品
scripts/
  tts.py              原稿 → 声（行ごとの wav と voice.json）
  export-timeline.ts  演出台本 → 音づくり用の時刻表（timeline.json）
  make_audio.py       音楽と効果音を合成し、声と混ぜる（mix.wav）
  estimate_runtime.py 台本の全行を読み上げて、章ごとの尺を計る
```

## 作り直し方

必要なもの：Node.js 20 以上、Python 3.10 以上、ffmpeg。

```console
npm install                                      # フォントも public/fonts に自動でコピーされる
python3 -m pip install -r scripts/requirements.txt

npm run sound      # 声を作る → 時刻表を作る → 音楽・効果音と混ぜる（public/ep001/mix.wav）
npm run check      # 1秒に1コマだけ書き出して、全体を目で確かめる（out/seq、約1分）
npm run render     # 本番の書き出し（out/ep001-opening.mp4）
npm run thumb      # サムネイルを書き出す
npm run estimate   # 台本の尺を計り直す
npm run dev        # ブラウザで動かしながら編集する（Remotion Studio）
```

- 声と音（`public/*/voice`、`mix.wav`）、フォント、書き出した動画は、リポジトリに入れていません。上のコマンドで同じものが作れます（音は、作り直しても1ビットも変わらないことを確認済み）。
- 書き出しの速さ：GPU のないクラウド環境（4コア）で、65秒の動画に約30分。手元のパソコンならもっと速いはずです。
- GPU のない Linux では、`remotion.config.ts` がソフトウェア描画に自動で切り替えます。

## しくみ（原稿を変えても、作り直せる理由）

1. 尺は、**声の長さから自動で決まります。** `lines.json` を書き換えて `npm run sound` をやり直すと、各行の長さが `voice.json` に入り、カット割り・字幕・効果音の時刻がすべて付いてきます。
2. 演出のきっかけは「何秒」ではなく「**何行めの、何番めの区切り**」で書いてあります（`direct.ts` の `cue("n07", 2)` など）。声を別のものに差し替えても、絵とせりふがずれません。
3. 画面の文字や図は、3D の物の位置から計算して重ねています（`src/lib/project.ts`）。カメラを動かしても、ラベルは物に付いてきます。

## 確かめたこと・確かめられていないこと

確かめたこと

- 型の検査とコードの検査が通ること（`npm run lint`）。
- 書き出した動画（65.5秒・1920×1080・30コマ/秒・音声つき）から1秒ごとに66コマを取り出し、すべて目で見て、字幕・図・カメラが意図どおりであること。この確認で見つけた札の重なり（2か所）は直し、直した場面を書き出して確かめた。
- 音量が YouTube の目安（−14 LUFS 前後）に収まっていること（実測 −14.7 LUFS、最大 −1.5 dBTP）。

確かめられていないこと

- **音を耳で聞いていません。** 作ったのは AI で、音は数値でしか確認できません。声の読み違い、音楽のうるささは、人の耳で1回聞いてください。
- **声は仮のものです**（Open JTalk）。機械的で、長く聞くには向きません。
- **事実は、公式サイトの原文を直接は読めていません**（検索結果の要約で確認）。`sources.md` の「公開前チェック」を通してください。

## 道具と権利

| もの | 条件 |
|---|---|
| [Remotion](https://www.remotion.dev/) | 個人、または従業員3人以下の会社は無料。4人以上の会社の事業として使う場合は有料ライセンス（[条件](https://www.remotion.dev/docs/license)） |
| フォント Noto Sans JP、Oswald | SIL Open Font License |
| 仮の声 | Open JTalk ＋ HTS Voice "Mei"（MMDAgent Project Team／名古屋工業大学、CC BY 3.0）。**この声のまま公開するなら、作者の表示が必要** |
| 音楽・効果音 | このリポジトリのコードで合成（借り物なし） |
| 3D の模型・絵・モグ主任 | すべてこのリポジトリのコード（写真・地図・他人の図は使っていない） |

このプロジェクトは、国土交通省や施設の管理者とは関係がありません。
