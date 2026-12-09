# 絵を作る場所と手順(自宅PC の Codex、ChatGPT)

**この手順は、まだ実物で確かめていない。** 仕組みは、依頼者の `video-autopipeline` スキル(vp.py の gen)と同じ考え方。初回に確かめて、分かったことを `lessons.md` に書く。

## 追加課金をしないための決まり
- Codexは、依頼者の**ChatGPTログイン**で使う。APIキーでは使わない。
- 道具(gen_images.py)は、`OPENAI_API_KEY` と `OPENAI_BASE_URL` を外してからCodexを呼ぶ。`codex login status` に「chatgpt」と出ないときは、作らずに止まる。
- 「usage limit」「上限」などの表示が出たら、そこで止まる。**別のアカウント、別のキー、別の有料サービスで続けない。** 解除を待ち、同じ命令をもう一度実行する(残りだけ作る)。
- 1枚につき作り直しは3回まで。
- キーやパスワードを、会話やファイルに書かない。ログインの操作は依頼者本人がする。

## A. 自宅PCをこのセッションにつなぐ(依頼者が選んだ方法・2026-12-09)

依頼者にしてもらうこと(1回だけ伝える):
1. 自宅PCで Claude のデスクトップアプリを開く。
2. 設定 → Claude Code → Remote Control で、作業用のフォルダを選ぶ(そのページにフォルダを足す所が無い場合もある、と添える)。
3. 「つないだ」と一言もらう。

こちらの手順:
1. フォルダの一覧を見る(`list_computer_folders`)。出ていれば、そのフォルダを要求する(`request_computer_folder`。依頼者の画面に許可の確認が出る)。
2. 一覧に無い、またはPCがオフラインなら、それを伝えて待つ。**くり返し確かめに行かない。** 依頼者が「つないだ」と言ったら、もう1回だけ見る。
3. つながったら、PCで `python3 .claude/skills/dasen-real/scripts/check_env.py` を動かす(何も入れない・何も変えない。Python、Pillow、numpy、ffmpeg、フォント、Codex とそのログインの種類を調べて、○×で出す)。無いものは、入れてよいかを依頼者に聞く(依頼者のPCに物を入れるので、勝手に入れない)。
4. このリポジトリの作業ブランチを、そのフォルダに取ってくる(または道具と回のフォルダだけを置く)。

## B. PCで絵を作る

```
S=.claude/skills/dasen-real/scripts
E=baseball-rap/episodes/<id>
codex login status
python3 $S/plan_sprites.py $E                                              # 指示文(済んでいれば不要)
python3 $S/gen_images.py gen $E --plan sprites.json --only ref             # 基準の絵
python3 $S/gen_images.py gen $E --plan sprites.json --only 03a,07a,13a     # 見本3人
python3 $S/gen_images.py check $E --plan sprites.json                      # 切り抜きと一覧
```
1. 基準の絵と見本3人ができたら、一覧(`check/sprites.jpg`)と絵を見る。ねらった絵柄か、緑がきれいに抜けるか、特徴が出ているか。
2. **見本を依頼者に見せる。** 絵柄と似せ方の了解をもらう。だめなら、共通の文(`plan_sprites.py` の `STYLE`)か、その選手の `sprite` を直す。
3. 了解が出たら残りを作る(`gen` を番号なしで。基準 → 全員の a → b → c の順)。
4. 1枚に数分かかる見込み(未確認)。40枚。上限に当たったら、続きは解除のあと。

Windowsでは `python3` の代わりに `python`、Codexは `codex.cmd`(道具が自動で切りかえる)。

## C. ChatGPTで手作業(Codexが使えないとき)

1. `baseball-rap/episodes/<id>/sprite-prompts.md` を開く。最初に共通の文、そのあとに絵ごとの文。
2. ChatGPTに、共通の文+その絵の文を貼って作る。2枚目からは基準の絵を、b・c はその人の a の絵も添付する。
3. 番号の名前で保存する(`ref.png`、`03a.png`)。
4. まとめて取り込む。
```
python3 $S/gen_images.py ingest $E --plan sprites.json --from <保存したフォルダ>
```
40枚は多いので、手作業なら「全員の a(13枚)+基準」だけ先に作る。a だけで動画は成り立つ。

## D. 絵と動画を運ぶ(まだ決めていない)

絵はPCにでき、動画の道具はクラウドにもPCにもある。運び方の候補:

| 方法 | 良い点 | 気になる点 |
|---|---|---|
| **PCで動画まで作る** | 運ばなくてよい。PCに完成品が残る | PCに Python、Pillow、numpy、ffmpeg、フォントが要る |
| PCからリポジトリへ push して、クラウドで受け取る | クラウドで続きができる。絵が消えない | 絵は1枚1〜3MB、40枚で数十MB〜100MB。リポジトリが重くなる。**入れる前に依頼者に聞く** |
| 会話に添付してもらう | 手軽 | 40枚は手間 |

- Google Drive経由は向かない(中身を取り出す道具が、絵のデータを会話の中に返すので、40枚は扱えない)。
- つながった時点でPCの中身を見て、依頼者と決める。決めたらこの節を書き直す。
- 合格した絵は作り直しに利用枠がかかる。**消える場所(クラウドの一時フォルダ)だけに置かない。**

## 困ったとき
| 症状 | 対応 |
|---|---|
| 一覧にPCのフォルダが出ない | 依頼者に、上のAの場所を伝える。出ない理由を決めつけない(プランや設定のせいと言わない) |
| 「Codex が ChatGPT でログインしていません」 | 依頼者本人が `codex login` を実行する。こちらでログインの操作はしない |
| 「利用上限の表示」で止まった | 待つ。回復の時刻が表示にあれば伝える。`NOW.md` に、どこまで作ったかを書く |
| 絵ができたのに見つからない | `logs/codex_<番号>.txt` を見る。Codexの保存先(`~/.codex/generated_images/`)から拾う作りになっている |
| 「背景が単色の緑でない」で落ちる | 床や影が付いている。共通の文の「no floor, no cast shadow」を残したまま作り直す |
| 「小さすぎる」で落ちる | 縦長 2:3・1024x1536 以上で頼んでいる。それでも小さいなら、生成の設定を確かめる |
| 左右が逆 | 作り直す前に、`sprites.json` に `"flip": true`(c は不可) |
| 同じ人に見えない | a を基準に b・c を作り直す。だめなら b・c を外し、a だけで出す |
| 3回作っても合格しない | ポーズを型どおりに戻す、または向きを変える(`sprite.md` の7) |

## 記録
- `logs/gen.log`:いつ、どの絵を、どの方法で作り、合格したか。
- `logs/codex_<番号>.txt`:Codexの返事。
- `sprites.json`:絵ごとの状態(pending / auto_ok / approved / rejected)、作った回数、不合格の理由。
- `rejected/`:不合格の絵(消さない)。

作業用のフォルダ(`incoming/`、`rejected/`、`check/`、`logs/`)はリポジトリに入れない設定。`sprites_src/`(元の絵)と `sprites/`(切り抜き)を入れるかは、上のDで決める。
