---
name: dasen-real
description: 最強打線ラップ動画の映像を、実写に見える品質で作る。1人3〜4枚のリアルな画像(構え→打った瞬間→見せ場)のカット設計、Codex(ChatGPTログイン)での画像生成と取り込み、自動検品と別担当の目視検品、打順表の横で映像が動く動画の書き出し(2560x1440)までを扱う。「画像をリアルに」「より鮮明に」「打った瞬間のシーンを入れて」「顔を出して」「打順の横に動く映像」「映像を作り直して」「Codexで画像を作って」と言われたとき、または dasen-rap の映像の工程に入ったときに使う。
---

# dasen-real：最強打線ラップのリアル映像

打順が替わるたびに、その選手の「構え → 打った瞬間 → 見せ場」を短いカットでつなぐ。画像は静止画で作り、カメラの動き(寄り、揺れ、フラッシュ、粒子)はコードで付ける。動画生成AIは使わない。

- 道具は、このSKILL.mdと同じフォルダの `scripts/` にある(リポジトリでは `.claude/skills/dasen-real/scripts/`)。
- 回ごとのデータは `baseball-rap/episodes/<id>/` に置く。
- 会議(`dasen-kaigi`)で決めたカット数・顔の扱い・ユニフォームに従う。議事録が無い、またはGOが出ていないなら、先に会議を開く。

## 絶対に守ること

1. **追加課金なし。** Codexは依頼者のChatGPTログインだけで使う。`OPENAI_API_KEY` を使わない(道具が自動で外す)。利用上限の表示が出たら止まり、回避しない。有料クレジットで動く画像・動画生成は使わない。
2. **実在の人物に似せない。** プロンプトに選手名・球団名を書かない(道具は書かない作りになっている。手で足さない)。顔を出す回も、架空の選手の顔にする。検品で「本人に似ている」と感じたら不合格にする。
3. **文字・ロゴ・背番号・ゲームの画面を入れない。** ユニフォームは色だけを書く。
4. **検品は別の担当が見る。** 画像を作った担当と、合否を決める担当を分ける。自動検品に通っただけの画像(auto_ok)で動画を完成扱いにしない。
5. **できていないことを、できたと言わない。** 下の「検証状況」にないことは「未検証」と報告する。
6. **不合格の画像は消さない。** `rejected/` に残る(あとで原因を調べるため)。
7. **画面の注記を消さない。** 「※映像はAI生成イメージ・人物は架空です(実際の試合映像ではありません)」は常に出す。

## どこで動かすか

| 作業 | クラウドのセッション | 依頼者の自宅PC |
|---|---|---|
| カット設計(plan_shots.py) | できる | できる |
| Codexで画像を作る(gen_images.py gen) | **できない**(CodexとChatGPTログインが無い) | できる(未検証) |
| ChatGPTで作った画像の取り込み(ingest) | できる(画像を渡してもらう) | できる |
| 検品、動画の書き出し | できる | Python、Pillow、ffmpeg、Notoフォントがあればできる |

クラウドで画像が要るときは、次のどれかになる。**どれにするかは依頼者に聞く**(会議の決定事項に入れる)。
- A. 依頼者が自宅PCで `gen_images.py gen` を動かし、できた `images/` を渡す。
- B. 依頼者がChatGPTに `prompts.md` のプロンプトを1枚ずつ貼り、保存した画像を渡す。
- C. 自宅PCのフォルダをこのセッションにつなぐ(Remote Control)。つながっていれば、こちらからAを動かせる。
- D. 画像なし(`panel` レイアウト)で先に出す。

くわしくは `references/codex.md`。

## 流れ

```
1 カット設計   plan_shots.py      → shots.json, prompts.md
2 画像を作る   gen_images.py gen  または ingest → images/NN.png …
3 自動検品     gen_images.py check → check/sheet.jpg
4 目視検品     別の担当が sheet.jpg と画像を見る → approve / reject
   (不合格は 2 に戻る。1カット3回まで)
5 動画にする   render_spirits.py  → video.mp4, thumbnail.jpg
6 動画の検品   別の担当がコマを見る
```

以下、`S=.claude/skills/dasen-real/scripts`、`E=baseball-rap/episodes/<id>` とする。

### STEP 1：カット設計
```
python3 $S/plan_shots.py $E/episode.json --shots 3
```
- `shots.json`(道具が読む一覧)と `prompts.md`(人が読む。ChatGPTに貼るときに使う)ができる。
- 1人3カットが基本。`--shots 4` で「手元」(打者)、「ミット」(投手)が増える。
- ファイル名は `NN.png`、`NN_2.png`、`NN_3.png`(NNは打順の並び順。`00` と `00_2`=タイトルの2枚、`ref`=設定画)。
- 見せ場は能力値で決まる(パワー85以上→本塁打、走力78以上→全力疾走、守備力85以上→好守備、それ以外→鋭い打球)。選手ごとに変えたいときは `visual.feat` に `本塁打`/`全力疾走`/`好守備`/`流し打ち`/`鋭い打球` のどれかを書く。型に無い場面は `visual.action` に英語の1文で書く。
- 顔は `episode.json` の `"faces"`(`show`=架空の顔をはっきり出す、`shade`=つばの影に入れて半分だけ見せる、`hide`=出さない)。`--faces` で上書きできる。迷う回は、1人分を `show` と `shade` の両方で作り、依頼者に見比べてもらう。
- **`visual.face` に、本人の特徴(髪、ひげ、目、年齢、肌)を写さない。** 省けば、決まった候補から順に割り当てる。外国出身の選手は `visual.foreign: true` とだけ書く。
- 作り直すと、合格済み(approved)の状態は引き継がれる。

### STEP 2：画像を作る
自宅PC(Codex):
```
python3 $S/gen_images.py gen $E --max 5        # まず5枚だけ
python3 $S/gen_images.py gen $E                # 残り全部
```
- 最初に `ref`(設定画)と1人分だけ作り、検品してから残りを作る。全部を一度に作らない(利用枠の無駄を防ぐ)。
- 上限の表示が出たら、道具が止まる。そこで報告して待つ。

ChatGPTなどで手作業:
```
python3 $S/gen_images.py ingest $E --from <画像を保存したフォルダ>
```
- 保存するときのファイル名を、カット番号にする(`04_2.png` など)。

### STEP 3:自動検品
```
python3 $S/gen_images.py check $E
python3 $S/gen_images.py status $E
```
自動で落とすのは、開けない・小さい(1280x720未満)・横長でない・ほぼ単色・ほかの画像とほぼ同じ、の5つだけ。**手、バット、文字、顔は自動では分からない。**

### STEP 4:目視検品(別の担当)
- `check/sheet.jpg`(1行=1人、左から 構え→打った瞬間→見せ場)と、元の画像を見る。
- 見る項目は `references/qa.md`。検品役への依頼文もそこにある。
- 結果を記録する。
```
python3 $S/gen_images.py approve $E --only 01,01_2,01_3
python3 $S/gen_images.py reject  $E --only 04_2 --reason "バットが2本"
```
- 不合格は STEP 2 に戻る(1カット3回まで)。3回で合格しないカットは、構図を変える(`visual.action`)か、そのカットを外す。
- `status` の `todo` が空で、`auto_ok` が0になったら次へ進む。

### STEP 5:動画にする
```
python3 $S/render_spirits.py --episode $E/episode.json --audio <曲> \
    --lyrics $E/lyrics.txt --alignment $E/alignment.json --out baseball-rap/out/<id>
```
- 画像があれば `live`(左に打順表、右に動く映像と打者の表示)になる。`--layout broadcast` は全画面、`panel` は画像なし。
- 2560x1440で書き出す(`--height 1080` や `2160` も選べる)。
- 先に一部だけ確かめる:`--start 20 --length 8`。
- **前奏は自動で切れる。** 歌詞の時刻(`alignment.json`)があれば、最初の歌い出しの0.3秒前から始まる(`--lead 0.3`。`--lead -1` で切らない)。切った秒数は `timing.json` の `intro_cut` に出る。
- **締めの画面は、題の画面に戻る**(`outro` を書かなければ)。「コメントで教えてください」のような呼びかけは出さない。
- 出力:`video.mp4`、`thumbnail.jpg`、`lyrics.ass`、`timing.json`。
- 能力の項目は `episode.json` の `ab_show` で選ぶ(例:巧打・長打・走力)。`ab_trajectory: false` で弾道を出さない。
- タイトルと締めの絵は、等分に切り替わり、ゆっくり寄る・引く・横に動く(打った瞬間の揺れとフラッシュは、選手のカットだけ)。
- 動きと仕上げの値、変え方は `references/real.md`。

サムネイル(打順表型)は、別の道具で作る。
```
python3 $S/make_thumbnail.py $E/episode.json --out baseball-rap/out/<id>/thumbnail.jpg
```
文字の決め方は `dasen-rap/references/publish.md`。

### STEP 6:動画の検品(別の担当)
書き出した動画から、打順が替わる所・打った瞬間・最初と最後のコマを取り出して見る。項目は `references/qa.md` の「動画」の節。

## episode.json の映像の項目

| 項目 | 例 | 意味 |
|---|---|---|
| `faces` | `"show"` | 架空の顔を出す。`"shade"` は顔をつばの影に入れる。`"hide"` は顔を出さない構図 |
| `uniform` | `"plain white jersey with navy trim, navy helmet and cap"` | 全員のユニフォーム(色だけ、英語) |
| `slots[].visual.hand` | `"L"` / `"R"` | 打席(投手は投げる手) |
| `slots[].visual.build` | `"lean"` | 体格 |
| `slots[].visual.face` | `"early 30s, light stubble"` | 架空の顔立ち(省くと自動で割り当て。**本人の特徴を写さない**) |
| `slots[].visual.foreign` | `true` | 外国出身の選手の枠。「日本人ではない架空の選手」とだけ入る |
| `slots[].visual.feat` | `"流し打ち"` | 見せ場の型を選ぶ(本塁打/全力疾走/好守備/流し打ち/鋭い打球)。省くと能力値から決まる |
| `slots[].visual.action` | 英語の1文 | 見せ場のカットを自分で書く(投手は最後のカット) |
| `slots[].visual.uniform` | 英語 | その選手だけ別のユニフォーム |
| `layout` | `"live"` | レイアウト |
| `hide_until_turn` | `["4番","代打"]` | その打順が来るまで、打順表の名前を「???」にする |
| `ab_show` | `[["巧打",1],["長打",2],["走力",3]]` | 画面に出す能力の項目(名前と、`ab` の何番目か)。省くと6項目 |
| `ab_trajectory` | `false` | 弾道を出さない |
| `slots[].thumb` | `".387"` | サムネの打順表で、名前の右に出す数字 |
| `grade` | `{"grain": 4.0}` | 仕上げの値の上書き |
| `ai_note` | 文字列 | 画面の注記の文(消さない。変えるだけ) |

## 報告の形(短く)
- 作った枚数、合格、不合格(理由つき)、残り。
- 止まった理由(上限、ログインなし、など)。
- 未検証のこと。
- 次に依頼者にしてほしいこと(あれば1つ)。

## 検証状況(2026-12-08)

| 項目 | 状況 |
|---|---|
| カット設計(plan_shots.py) | 001〜005で実行し、shots.json と prompts.md ができることを確認。見せ場の指定(feat、action)、顔の3つの設定(show、shade、hide)の文の出方も確認 |
| 画像の取り込み・自動検品・一覧シート・合否の記録 | 試験用の画像で確認(検査の中身は上の5つだけ) |
| **Codexでの実際の画像生成** | **未検証**(クラウドにCodexが無い。自宅PCで初回に確かめる) |
| 設定画を参照に付けて、同じ選手が揃うか | 未検証 |
| プロンプトで実際に写真らしい絵が出るか、架空の顔が自然に出るか | 未検証(実物の画像をまだ1枚も作っていない) |
| 動画の書き出し(live、複数カット、名前を伏せる、注記、1440p) | 試験用の画像と動画で確認 |
| 能力の項目を選ぶ(ab_show)、タイトルの絵を2枚にする | 005のデータと試験用の画像で、コマを取り出して確認 |
| 打順表型のサムネ(make_thumbnail.py、決め手の数字つき) | 001と005のデータで作り、見て確認 |
| 顔を影に入れる設定(shade)で、実際にどう写るか | 未検証(プロンプトの文が切り替わることだけ確認) |
| 本物の画像を使った完成動画 | 未作成 |
| 目視検品を別の担当で回す流れ | 手順は決めた。実物では未実施 |
| 効果音(打球の音)を曲に重ねる | 未実装 |

実物で確かめたら、この表と `references/lessons.md` を直す。

## 参考資料
- `references/real.md`:リアルに見せる考え方、プロンプトの型、動きと仕上げの値、変え方
- `references/qa.md`:画像と動画の検品項目、検品役への依頼文
- `references/codex.md`:自宅PCでCodexを動かす手順、ChatGPTで手作業する手順、困ったとき
- `references/lessons.md`:これまでの失敗と学び
