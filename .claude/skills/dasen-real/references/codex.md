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
python3 $S/gen_images.py gen $E --plan sprites.json --only 03a,07a,13a     # 見本3人(a)
python3 $S/gen_images.py gen $E --plan sprites.json --only 03b,03c         # そのうち1人の b・c
python3 $S/gen_images.py check $E --plan sprites.json                      # 切り抜きと一覧
```
1. 基準の絵と見本ができたら、一覧(`check/sprites.jpg`)と絵を見る。ねらった絵柄か、緑がきれいに抜けるか、特徴が出ているか、**1人の a・b・c が同じ人に見えるか**。
   - 参照画像を付けた最初の1枚(`03a`)で、`logs/codex_03a.txt` を見て、指示文がちゃんと届いているかを確かめる(渡し方は下の「Codex に渡す形」。受け付けは確認済み、絵ができるかは未確認)。
2. **見本を依頼者に見せる。** 絵柄と似せ方の了解をもらう。だめなら、共通の文(`plan_sprites.py` の `STYLE`)か、その選手の `sprite` を直す。
3. 了解が出たら残りを作る(`gen` を番号なしで。基準 → 全員の a → b → c の順)。
4. 1枚に数分かかる見込み(未確認)。40枚。上限に当たったら、続きは解除のあと。

Windows では `python` や `py` が当てにならないことがある(自宅PCでは `python` が Store の案内だけで、`py` も先頭行の `python3` 指定でその案内を呼んだ)。Python 本体の場所(例 `%LOCALAPPDATA%\Programs\Python\Python311\python.exe`)を直接指定するか、`py -3.11 <道具>` で動かす。

Codex の場所は道具が探す(`codexbin.py`): 環境変数 `DASEN_CODEX` → PATH の `codex.exe` / `codex.cmd` / `codex` → Windows の Codex アプリ(Store版)に入っている `app\resources\codex.exe`。**自宅PCは、この Codex アプリ同梱の物を使っている**(CLI を別に入れていない)。

### Codex に渡す形(12-09)
```
codex exec --skip-git-repo-check -s workspace-write -C <incoming> --json -o logs/codex_<番号>.txt -i 基準.png -i 本人a.png -- "<指示文>"
```
- `--` は、いくつでも受ける `-i` の並びをそこで終える区切り。
- **codex.exe(Windows の Codex アプリ同梱)と Linux/Mac の codex には、指示文を引数で渡す。** 自宅PCで、参照画像と指示文の両方が届き、見本6枚ができた(12-09 夜)。
- **npm で入れた Windows 版(`codex.cmd`)のときだけ、指示文を標準入力で渡す**(最後を `-- -` にする)。`codex.cmd` は cmd.exe を通るので、改行や記号(`& % ^ "`)で文が切れるため。この形は、クラウドに本物の 0.175.0 を入れて、複数行・記号入りの文と画像2枚が Codex の記録にそのまま入るところまで確かめた(実機の `codex.cmd` では未確認)。
- 絵は、まず Codex 自身の保存先 `$CODEX_HOME/generated_images/…`(ふだんは `~/.codex/generated_images/…`)にできる(Codex 本体に組み込まれた説明より)。指示文で「`incoming/<番号>.png` に保存」と頼み、置かれなかったら、道具が保存先を**何段下でも**探して、今回できた絵を拾う。
- 上限の知らせは「usage limit」のほか `UsageLimitExceeded` / `usage_limit` の形もある。道具はどれでも止まる。
- `codex exec` は、人の承認が要る操作をすぐ断る(実行中に「ask a human for approval」の注意が出る)。保存先へのコピーが断られても、上の「拾う」で受け取れる見込み(未確認)。設定は勝手に変えない。
- 本体の中に、絵を作る道具の設定として「背景を透明にする(transparent background)」と「参照画像のパス(referenced_image_paths)」がある。透明が使えれば緑の切り抜きが要らなくなるかもしれないが、**どちらも未確認**。試すなら見本の段階で、依頼者の了解を取ってから。

## C. ChatGPTで手作業(Codexが使えないとき)

1. そのまま貼れる指示文を作る(共通の文まで入った物。スマホでも1回貼るだけで済む)。
```
python3 $S/plan_sprites.py $E --paste ref,03a,07a,13a    # sprite-paste.md ができる。all で全部
```
2. ChatGPTに、枠の中身を全部そのまま貼って作る。2枚目からは基準の絵を、b・c はその人の a の絵も添付する(何を付けるかは、絵ごとに書いてある)。
3. 番号の名前で保存する(`ref.png`、`03a.png`)。
4. まとめて取り込む。
```
python3 $S/gen_images.py ingest $E --plan sprites.json --from <保存したフォルダ>
```
40枚は多いので、手作業なら「全員の a(13枚)+基準」だけ先に作る。a だけで動画は成り立つ。

**自宅PCがつながる前に、絵柄だけ先に確かめたいとき**にも、このやり方が使える。依頼者にスマホのChatGPTで基準の絵と見本1〜3枚を作ってもらい、会話に貼ってもらう(頼むのは依頼者の手間になるので、やるかどうかは依頼者が決める)。貼られた絵は、会話に付いたファイルとして受け取り、上の ingest で取り込む(この受け取り方は未確認)。

`sprite-prompts.md` は、共通の文と絵ごとの文を分けて並べた一覧(全体を見わたす用)。

## D. 絵と動画を運ぶ

**005 で決めたこと(依頼者・2026-12-10): 絵はPCに置いたまま、動画もPCで書き出す。** PCに ffmpeg(`winget install --id Gyan.FFmpeg -e`)と表示用の書体(`fetch_fonts.py`)を入れる。絵のフォルダ(`sprites/`・`sprites_src/`・`sprites_mock/`)は `baseball-rap/.gitignore` で Git から外した(公開リポジトリなので)。次の回からも、変える理由が無ければこの形。

以下は、決める前に並べた候補(記録として残す)。

絵はPCにでき、動画の道具はクラウドにもPCにもある。運び方の候補:

| 方法 | 良い点 | 気になる点 |
|---|---|---|
| **PCで動画まで作る** | 運ばなくてよい。PCに完成品が残る | PCに Python、Pillow、numpy、ffmpeg が要る(`check_env.py` で分かる)。表示用の書体は `python fetch_fonts.py` で取る(無料)。足りない字はOSの日本語ゴシック体を道具が探す(Windows・Macでは未実行) |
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
| 絵ができたのに見つからない | `logs/codex_<番号>.txt` を見る。Codexの保存先(`~/.codex/generated_images/` の下、何段でも)から、その回にできた絵を拾う作りになっている |
| 「背景が単色の緑でない」で落ちる | 床や影が付いている。共通の文の「no floor, no cast shadow」を残したまま作り直す |
| 動画の道具が「日本語のゴシック体が見つからない」で止まる | `check_env.py` で書体の行を見る。OSに日本語の書体が無いなら、環境変数 `DASEN_FONT_BLACK` に書体ファイルの場所を入れる |
| Codex が指示文なしで止まる/すぐ終わる | `logs/codex_<番号>.txt` を見る。指示文は標準入力で渡している(`-- -`)。0.175.0 と違う版なら `codex exec --help` で「`-` で標準入力から読む」かを確かめる |
| Windows で文字化けする/`UnicodeEncodeError` で止まる | 道具は表示を UTF-8 にそろえている(`utf8io.py`)。自分で書いた小さな Python で出るなら、`set PYTHONUTF8=1`(PowerShell は `$env:PYTHONUTF8=1`)を付けて動かす |
| 「小さすぎる」で落ちる | 縦長 2:3・1024x1536 以上で頼んでいる。それでも小さいなら、生成の設定を確かめる |
| 左右が逆 | 作り直す前に、`sprites.json` に `"flip": true`(c は不可) |
| 同じ人に見えない | a を基準に b・c を作り直す。だめなら b・c を外し、a だけで出す |
| 3回作っても合格しない | ポーズを型どおりに戻す、または向きを変える(`sprite.md` の7) |

## 記録
- `logs/gen.log`:いつ、どの絵を、どの方法で作り、合格したか。
- `logs/codex_<番号>.txt`:Codexの返事。
- `sprites.json`:絵ごとの状態(pending / auto_ok / approved / rejected)、作った回数、不合格の理由。
- `rejected/`:不合格の絵(消さない)。

作業用のフォルダ(`incoming/`、`rejected/`、`check/`、`logs/`)と、絵のフォルダ(`sprites_src/` 元の絵、`sprites/` 切り抜き、`sprites_mock/` 試験用)は、リポジトリに入れない設定(上のD)。
