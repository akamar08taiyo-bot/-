# 画像を作る場所と手順(Codex、ChatGPT)

**この手順は、まだ実物で確かめていない。** 仕組みは、依頼者の `video-autopipeline` スキル(vp.py の gen)と同じ考え方で作ってある。初回に確かめて、分かったことを `lessons.md` に書く。

## 追加課金をしないための決まり
- Codexは、依頼者の**ChatGPTログイン**で使う。APIキーでは使わない。
- 道具(gen_images.py)は、`OPENAI_API_KEY` と `OPENAI_BASE_URL` を外してからCodexを呼ぶ。`codex login status` に「chatgpt」と出ないときは、作らずに止まる。
- 「usage limit」「上限」などの表示が出たら、そこで止まる。**別のアカウント、別のキー、別の有料サービスで続けない。** 回復を待つか、依頼者に聞く。
- キーやパスワードを、会話やファイルに書かない。

## A. 自宅PCでCodexを動かす

必要なもの:Codex CLI(ChatGPTでログイン済み)、Python 3、Pillow、このリポジトリ。

```
cd <リポジトリ>
codex login status          # ChatGPT でログインしているか
python3 .claude/skills/dasen-real/scripts/plan_shots.py baseball-rap/episodes/<id>/episode.json --shots 3
python3 .claude/skills/dasen-real/scripts/gen_images.py gen baseball-rap/episodes/<id> --only ref,01,01_2,01_3
python3 .claude/skills/dasen-real/scripts/gen_images.py check baseball-rap/episodes/<id>
```

1. 最初は、設定画(`ref`)と1人分(`01`,`01_2`,`01_3`)だけ作る。
2. `check/sheet.jpg` と画像を見て、写真らしく出ているか、左右が合っているかを確かめる。
3. 良ければ残りを作る(`gen` を番号なしで実行)。だめなら、プロンプトの型(`plan_shots.py` のスタイル文)を直してから作り直す。
4. 1枚に数分かかる見込み。41枚で1〜2時間。上限に当たったら、続きは回復してから(同じ命令をもう一度実行すると、残りだけ作る)。

Windowsでは `python3` の代わりに `python`、Codexは `codex.cmd` として呼ばれる(道具が自動で切り替える)。

できた画像は `baseball-rap/episodes/<id>/images/` に入る。クラウドのセッションで動画にするときは、このフォルダを渡してもらう(下のD)。

## B. ChatGPTで手作業

1. `baseball-rap/episodes/<id>/prompts.md` を開く。最初に「共通のスタイル文」、そのあとにカットごとの文がある。
2. ChatGPTに、スタイル文+そのカットの文を貼って画像を作る。2枚目からは、設定画を一緒に添付する。
3. 保存するときのファイル名を、カット番号にする(`01.png`、`01_2.png`、`ref.png`)。
4. 1つのフォルダにまとめて、取り込む。
```
python3 .claude/skills/dasen-real/scripts/gen_images.py ingest baseball-rap/episodes/<id> --from <フォルダ>
```
枚数が多い(41枚)ので、手作業なら `--shots 2`(構え+打った瞬間、27枚)にするか、主役の数人だけ3カットにする手もある。

## C. 自宅PCのフォルダをクラウドのセッションにつなぐ

依頼者が、自宅PCのClaudeアプリ(設定 → Claude Code → Remote Control)でフォルダを共有していると、クラウドのセッションからそのPCでAの命令を動かせる。つながっているかは、こちらで一覧を見れば分かる。一覧に無いときは、依頼者に上の設定の場所を伝える(そのページにフォルダを足す機能が無い場合もある、と添える)。

## D. 画像をクラウドに渡す
- 会話に画像を添付してもらう(まとめてzipでもよい)。添付されたフォルダを `ingest --from` に渡す。
- 画像をリポジトリに入れる方法もあるが、1回で数十MBになる。入れる前に依頼者に聞く。

## 困ったとき
| 症状 | 対応 |
|---|---|
| 「Codex が ChatGPT でログインしていません」 | 依頼者本人が `codex login` を実行する。こちらでログインの操作はしない |
| 「利用上限の表示」で止まった | 待つ。何時ごろ回復するかが表示にあれば、それを伝える |
| 画像ができたのに見つからない | `logs/codex_<番号>.txt` を見る。Codexの保存先(`~/.codex/generated_images/`)から拾う作りになっている |
| 「小さすぎる」で落ちる | プロンプトに「largest available size」がある。それでも小さいなら、生成の設定(大きさ)を確かめる |
| 同じ選手に見えない | 設定画と、1枚目(`NN.png`)を参照に付けている。揃わなければ、顔立ちの文(`visual.face`)を具体的にする |
| 3回作っても合格しない | 構図を変える(`visual.feat` を別の型に、または `visual.action`)。それでもだめなら、そのカットを外す |

## 記録
- `logs/gen.log`:いつ、どのカットを、どの方法で作り、合格したか。
- `logs/codex_<番号>.txt`:Codexの返事。
- `shots.json`:各カットの状態(pending / auto_ok / approved / rejected)、作った回数、不合格の理由。
- `rejected/`:不合格の画像(消さない)。

作業用のフォルダ(`incoming/`、`rejected/`、`check/`、`logs/`)はリポジトリに入れない設定にしてある。
