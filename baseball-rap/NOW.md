# 現在地(止まったら、ここから再開する)

最終更新: 2026-12-09

## いま進めている依頼(2026-12-09 の指示で方針変更)

依頼者の指摘: 「画像が全く似ていない。品質が低い。パワプロかプロスピのどちらかに寄せる。時間をかけてよい。ショート動画で公開するだけ(収益化するとは言っていない)」

決めたこと(依頼者の回答つき):
1. 絵はプログラム描き(chara.py)をやめる。**画像生成AIで作った高品質な3Dデフォルメ選手(パワプロ寄り)** にする。
2. 画像は **自宅PCの Codex(ChatGPTログイン・追加課金なし)** で作る(依頼者が選択)。自宅PCの Remote Control 待ち。
3. 動画は **縦長 9:16(YouTubeショート用、1080x1920)** に作り直す(依頼者が選択)。
4. 変えないこと: 打順の一覧は出さない/次の打者は分からない/特殊能力は強みと弱点の両方/選手の特徴をとらえる。
5. 既存ゲームのキャラのデザインや画面をそっくり写すことはしない(収益化の有無に関係なく)。ロゴ・球団名の文字も入れない。

## 進み具合

- [x] 005 の曲: Suno で4テイク作り、D(45b54411…)を選定。歌い出し0.3秒。`alignment.json` に言葉ごとの時刻。100.58秒で切る(`suno.end_at`)
- [x] 縦長の動画ツール `render_shorts.py`(1080x1920)。**仮の絵(プログラム描き)で動作確認まで**。本番の絵ではまだ動かしていない
- [x] 絵の道具: `plan_sprites.py`(指示文)、`gen_images.py --plan sprites.json`(Codexで作る・検品)、`sprite.py`(緑の背景を抜く)
- [x] 13人の絵の指示(`episode.json` の各 slot の `sprite`)→ `sprites.json`(進行表・40枚)と `sprite-prompts.md`
- [x] 005 の議事録に第4版(方針変更)を追記
- [x] 縦長の画面の見本(仮の絵・3x3のコマ)を依頼者に送った(12-09)。歌われた数字が体を隠し続ける所は直した(大きく出て、足もとへ下がる)
- [x] 要る物の確認の道具 `check_env.py`(PCをつないだら最初に動かす)。そのまま貼れる指示文 `sprite-paste.md`(基準の絵+見本3人。`plan_sprites.py --paste`)
- [x] 仮の絵・音なしの試作(通し 1080x1920・101秒)を書き出して依頼者に送った(12-09)。置き場所: `baseball-rap/out/005_shisaku_kari_otonashi.mp4`(Gitには入れていない。消えたら下の「試作の作り直し方」)
- [x] 別の担当に説明書と道具を突き合わせてもらい、指摘13項目を直した(12-09)。重いもの: 公開不可の表示もれ、目視前の絵が既定で使われる、PCで書体が見つからない。くわしくは `dasen-real/references/lessons.md`
- [ ] 12-09: PC(LAPTOP-TCPIGDMV)のフォルダ「claude-api-test」は一覧に出たが「クラウドのセッションには使えない(not_available)」。原因は不明(アプリが古い/隠しフォルダ/クラウドからの実行が不許可、のどれか)。ターミナルの `claude remote-control` で出したフォルダは、クラウドのセッションに使わせられないことがある(こちらがそれを勧めたのは誤り)。→ **方針: PCの接続を追いかけるのをいったんやめ、ChatGPTで手作業(まず ref 1枚)に切りかえるよう依頼者に提案。** 最初の1枚で、チャットに貼られた画像をこちらで受け取れるかを確かめる
- [x] 12-09: デスクトップに `dasen` を作って Remote Control に登録、許可あり、アプリを入れ直してPCを再起動。それでも「クラウドには使わせない(not_available)」のまま。原因は不明(Windows 版がまだ対応していない可能性)。こちらで直せる所は無い
- [x] **PCの上で動く Claude Code で続ける**(依頼者が「先々を考えてもつなぎたい」と希望したため)。引き継ぎは `baseball-rap/PC-HIKITSUGI.md`(最初に貼る文つき)
- [ ] 12-09 夜: PC側のセッションで開始。作業フォルダは `%USERPROFILE%\OneDrive\デスクトップ\dasen`(**OneDrive の同期対象**。容量と同期のつかみに注意。依頼者に伝えた)。作業ブランチを clone 済み(全体で約3.6GB)
  - PCの状態: Python 3.11(`python` の名前は Store の案内だけ。本体は `%LOCALAPPDATA%\Programs\Python\Python311\python.exe`。`py` は先頭行の python3 指定で Store の案内を呼んでしまう)、Pillow・numpy あり。ffmpeg・ffprobe・表示用フォントは無い(動画のときに依頼者に聞く)
  - Codex: CLI は別に入れていないが、**Codex アプリ(Store版)に同梱の codex.exe** が使える。ChatGPT でログイン済み。道具が自動で見つけるように直した(`codexbin.py`)
  - [x] 見本6枚(ref・03a・07a・13a・03b・03c)を Codex で作った。6枚とも1回目で自動検品に合格(auto_ok)。1枚 約2〜3分。参照画像と指示文が届くこと、b・c が a と同じ人に見えること、緑がきれいに抜けることを確認
  - 一覧: `episodes/005-kouda-since-1995/check/mihon.jpg`(6枚を名札つきで並べた物)と `check/sprites.jpg`(道具の一覧)。依頼者に送った
  - 気になる点: 3人とも目線が投手・打者の側を向いていない(体の向き・利き手・耳当ての側は合っている)
    - 12-09 クラウド側で、直し方を切り替えで用意した(既定は今のまま)。依頼者が「直す」と言ったら: `episode.json` に `"sprite_gaze": "opponent"` を足す → `plan_sprites.py` → 03a・07a・13a(と 03b)を作り直して見比べる。くわしくは `dasen-real/references/sprite.md` の3。効くかは未確認
  - 絵(`sprites_src/`・`sprites/`)は **Git に入れていない**(公開リポジトリなので、入れるかは依頼者に聞く)。PCの dasen フォルダにだけある
  - [x] 12-10: 依頼者「続けてください」→ 見本の絵柄で量産してよい、と受け取った(目線の直し・絵を Git に入れるかは返事なし → 目線はそのまま、絵は Git に入れない)
  - [x] 12-10 朝: 量産が済んだ。39枚(12c は作らない)すべて1回目で自動検品に合格。警告「かたまり2つ」は 09a・10b・07c・09c。1枚 約1.5〜2.5分、上限の表示は出なかった
  - [x] 12-10: 別の担当(サブエージェント)の目視検品 → **合格20・不合格18・反転で直せる0**。記録済み(`sprites.json` の status と note)。不合格の内わけ: b の握りが逆5(03b,04b,07b,09b,10b)、c 9枚(左右の取り違え 02c,04c,07c,08c/首のねじれ 01c,10c/バットを持ったまま走る 03c,09c/浮いたバット 01c,05c)、ほか 02b(手袋の記号)・11b(腕の角度)・12a(正面の棒立ち・脇の色が逆)・13b(フォークの形が無い)。切り抜き・背番号の数字・絵柄の揃いは全体に問題なし。「かたまり2つ」の4枚は、つながっていて不良ではなかった
  - [x] 12-10: 指示文を直した(コミット 1b4815fd)。`plan_sprites.py` に b の握りの念押し(grip_words)、c の首と左右(back_words)、手袋などにも記号なし、ポーズごとの追加参照(`"refs"`)を足した。`episode.json` の該当ポーズの文を直した。12a は合格した 12b を参照に付ける。合格した7枚(01b,05b,06b,08b,06c,11c,13c)は共通の文が変わったので `prompt_changed` が付くが、作り直さない
  - [x] 12-10 9時すぎ: 18枚の作り直し(2回目)が済んだ。18枚とも自動検品に合格(警告「かたまり2つ」は 09b・07c)。コミット c3ab9550
  - [x] 12-10: 2回目の検品(新しい別の担当)→ 18枚中13枚合格。**合格は計33枚**。不合格5枚: 12a(正面の棒立ちのまま)、02b(頭が大きい)、04b(バットの先と球が捕手側)、11b(球が頭の上に浮く)、04c(振り終わりの左右が逆)。指示文を直した(grip_words に「バットの先と球は投手側」、12a は view を指定、ほか各ポーズ)。コミット 21756fff・d238651e
  - [x] 12-10 9時50分: 5枚の作り直し(3回目)が済んだ。5枚とも自動検品に合格。コミット bb067bd3
  - [x] 12-10 10時: 3回目の検品(3人目の別の担当)→ 12a・04b・11b は合格。**合格は計36枚**(動画に出る38枚のうち)。02b(頭がまだ a・c より大きい)と 04c(耳当てが右耳=左打者用)は3回作っても不合格 → 作り直しの上限。3回目の絵は rejected/02b_3.png・04c_3.png
  - 動画の道具は、b・c が無いとき同じ人の a を使う(render_shorts.py の Sprites.get)。なので 02b・04c が無くても動画は作れる
  - [x] 12-10 夜: 依頼者「はい」→ 02b・04c の4回目(上限を超えるのを認めた)と、ffmpeg・書体を入れることの両方への返事と受け取った
    - gen_images.py に `--attempts` を足した(上限を上げるのは依頼者が認めたときだけ)。打者の c に「耳当ては背中から見て絵のどちら側か」、02b に 02c を参照に付けた → 4回目は2枚とも自動検品に合格 → 4人目の別の担当の検品で2枚とも合格。**動画に出る38枚がすべて合格(approved)**。一覧 check/ichiran_1.jpg・2.jpg
    - ffmpeg 9.1 を winget で入れた(1回目は GitHub につながらず止まったので止めて、2回目で入った)。**このアプリ(Claude Code デスクトップ)の中からは WinGet\Links が見えない**。動画の道具を動かす前に `C:\WINDOWS\system32;C:\WINDOWS;C:\WINDOWS\System32\Wbem;C:\WINDOWS\System32\WindowsPowerShell\v1.0\;C:\WINDOWS\System32\OpenSSH\;C:\Program Files\Git\cmd;C:\Program Files\nodejs\;C:\Program Files\GitHub CLI\;C:\Users\akama\.cargo\bin;C:\Users\akama\AppData\Local\Microsoft\WindowsApps;C:\Users\akama\AppData\Local\Programs\Microsoft VS Code\bin;C:\Users\akama\AppData\Roaming\Programs\Zero Install;C:\Users\akama\AppData\Roaming\npm;C:\Users\akama\AppData\Local\PowerToys\DSCModules\;C:\Users\akama\AppData\Local\Microsoft\WinGet\Packages\oschwartz10612.Poppler_Microsoft.Winget.Source_8wekyb3d8bbwe\poppler-25.07.0\Library\bin;C:\Users\akama\.local\bin;C:\Users\akama\AppData\Local\Programs\Python\Python311;C:\Program Files\nodejs;C:\Program Files\Git\mingw64\bin;C:\Program Files\GitHub CLI = "C:\Users\akama\AppData\Local\Microsoft\WinGet\Packages\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\ffmpeg-9.1-full_build\bin;C:\WINDOWS\system32;C:\WINDOWS;C:\WINDOWS\System32\Wbem;C:\WINDOWS\System32\WindowsPowerShell\v1.0\;C:\WINDOWS\System32\OpenSSH\;C:\Program Files\Git\cmd;C:\Program Files\nodejs\;C:\Program Files\GitHub CLI\;C:\Users\akama\.cargo\bin;C:\Users\akama\AppData\Local\Microsoft\WindowsApps;C:\Users\akama\AppData\Local\Programs\Microsoft VS Code\bin;C:\Users\akama\AppData\Roaming\Programs\Zero Install;C:\Users\akama\AppData\Roaming\npm;C:\Users\akama\AppData\Local\PowerToys\DSCModules\;C:\Users\akama\AppData\Local\Microsoft\WinGet\Packages\oschwartz10612.Poppler_Microsoft.Winget.Source_8wekyb3d8bbwe\poppler-25.07.0\Library\bin;C:\Users\akama\.local\bin;C:\Users\akama\AppData\Local\Programs\Python\Python311;C:\Program Files\nodejs;C:\Program Files\Git\mingw64\bin;C:\Program Files\GitHub CLI"` を足す。ターミナルでは ffmpeg がそのまま動く
    - 書体5個(Google Fonts の公開リポジトリ、合計 約17MB)を assets/fonts に取った(Git に入らない)。check_env.py は「動画を作る: できる」
    - **いま: 依頼者が曲を置くのを待っている**(絵と道具はそろった)。曲が来たら: PATH に ffmpeg を足す → 15秒の試し(--start 20 --length 15 --height 960)→ 依頼者に見せる → 本番(--jobs 4)
    - **曲の mp3 が PC に無い**(作業フォルダ・ダウンロード・デスクトップ・ミュージックを探した)。依頼者に `baseball-rap/out/005/005_takeD.mp3` に置いてもらう。Suno から取り直さない
    - 曲なしで試し: `render_shorts.py --duration 101 --stills ...` で静止画8枚 → 日本語・書体・絵の位置は出た(6秒)。いくつかの場面で能力の札が重なって見えるが、出てくる途中かもしれない。曲を入れた動画で確かめる  - (済み)依頼者の返事待ち(12-10 夕方)。一覧 check/ichiran_1.jpg・ichiran_2.jpg を見せた(作り直し: `python .claude/skills/dasen-real/scripts/ichiran.py <ep>`)。聞いていること: (1) 02b・04c をどうするか(使わない/3回目の絵で良しとする/4回目を作る)、(2) 動画の書き出しのため ffmpeg(winget)と書体(fetch_fonts.py)を入れてよいか、(3) 目線や似せ方で気になる絵はあるか
  - (済み)5枚を、3人目の別の担当が目視検品
  - (済み)5枚の作り直し(3回目=最後)。命令: `gen ... --only 12a,02b,04b,11b,04c`。このあと別の担当が5枚を検品 → まだ不合格の物は、作り直しの上限(3回)に届くので、依頼者に見せて決めてもらう
  - (済み)作り直した18枚を、新しい別の担当が目視検品(`check/qa/*.jpg` は作り直し済み。作り直すときは `python .claude/skills/dasen-real/scripts/qa_sheets.py <ep>`)。止まっていたら、同じ18枚の検品を頼み直す
  - (済み)不合格18枚の作り直し(2回目)。命令: `gen_images.py gen <ep> --plan sprites.json --only 12a,02b,03b,04b,07b,09b,10b,11b,13b,01c,02c,03c,04c,05c,07c,08c,09c,10c`。止まったら `status` の todo から 12c を除いたものを `--only` で続きから。1枚3回まで(attempts が3になったら作らない)
  - このあと: 作り直した18枚を、また別の担当が目視(`check/qa/*.jpg` を作り直してから)→ 記録 → まだ不合格なら3回目 → 一覧を依頼者に見せる
  - 再開チェック: このPCのセッションに1時間ごとの定期タスク(毎時17分)を入れた。Claude を閉じると消える
- [x] 12-09: クラウド側で、PC(Windows)向けの下準備。表示とファイルの文字コードを UTF-8 にそろえた(`utf8io.py`)。上限の見張りに `UsageLimitExceeded` を追加。Codex の保存先を何段でも探すように。Codex への指示文は、実機で通った「引数で渡す」形を codex.exe と Linux/Mac で残し、npm 版の `codex.cmd` のときだけ標準入力で渡す(cmd.exe が改行で文を切るため。クラウドの 0.175.0 で受け付けを確認)。クラウドで文字コードを ASCII に落とし、日本語・空白・`'` 入りのフォルダで、計画→仮の絵→検品→書き出し(音つき)と、にせ Codex での3通りが通った。**PC側は次に始めるとき `git pull` でこの変更を取りこむ**(実機の Windows では未確認。文字化けしたら知らせてもらう)
- [ ] クラウドからPCのフォルダを使う形は、アプリの更新を待って、ときどき確かめる(list_computer_folders)(依頼者の操作)。つながったら下の「画像の作り方」へ。12-09 に2回見たが、まだ一覧に出ていない
- [ ] 見本(基準の絵+3人ぶん)→ 依頼者に絵柄と似せ方を見てもらう(**見本はできた。12-10 に依頼者「続けてください」→ 量産中**)→ 残りを量産 → 目視検品
- [ ] 本番の絵で動画を書き出す → 別担当の目視検品 → 依頼者に見せる
  - **12-10 依頼者が決定: 動画はPCで書き出す(A)。** PCに ffmpeg(winget)と表示用の書体(fetch_fonts.py)を入れる(入れる直前に依頼者に一言確かめる)。手順は `baseball-rap/PC-HIKITSUGI.md` の「動画を書き出す段階になったら」。絵は Git に入れない(`.gitignore` に `sprites/`・`sprites_src/` を足した)
- [x] 曲の音声ファイル: 12-09 に依頼者の了解を受けて、テイクDの mp3 を取った(ダウンロードクレジット1使用。**残り4**)。置き場所 `baseball-rap/out/005/005_takeD.mp3`(Gitに入れない。**このリポジトリは公開設定**なので、曲を入れると公開される)。同じファイルを依頼者に渡してある。消えていたら、取り直さずに依頼者からもらう
- [x] 音つきの試作(仮の絵)を書き出して依頼者に送った(12-09)。`baseball-rap/out/005/005_shisaku_oto_tsuki.mp4`。音は0.3秒で歌い出し、100.58秒で切れて無音0.5秒、を音量の数字で確認
- [x] 概要欄をショート用に書き直し(打順の一覧と呼びかけを外した)。表紙は作らない(ショートのサムネは動画の中のコマから選ぶ)
- [x] スキル3つ(dasen-kaigi / dasen-rap / dasen-real)・README・000の議事録(1b)を新方針に直した
- [x] 数字の再確認(12-09): 近藤「最高出塁率 5度」=合っている(2026年に5度目)、宮西「424ホールド・908登板」=合っている。NPB公式ページの検索結果の要約で確認。→ **12-09 にNPB公式の本文で確認し直した**(作業場の通信設定に npb.jp と pacificleague.com を依頼者の承認で追加)。動画に出す39項目のうち37項目をNPB公式の本文で確認(12-10 に追加で5項目)、食いちがい無し。残り2項目(坂本『セの遊撃手で初』、上原『沢村賞』)はNPBに確かめる場所が無く、出典は報道。内川の『右打者の歴代最高』は、NPBの文言が『セ・リーグ記録』だが、歴代打率の表で上の6人がみな左打者なので合っている(`episode.json` の `fact_recheck`)
- [x] 青木の背番号は **23** に決定(依頼者、12-09)。指示文はもとから23なので作り直し不要
- [ ] 見た目の未確認点(`episode.json` の `sprite_check.unverified`。ひげ、髪、ヘルメットの色)は、見本の絵ができた時に依頼者に見てもらう

## 画像の作り方(自宅PCがつながったら)

```
# PC側: まず python3 .claude/skills/dasen-real/scripts/check_env.py(足りない物を調べる。何も入れない)
# codex login status が ChatGPT になっていること(APIキーは使わない)
E=<005のフォルダ>
python3 gen_images.py gen $E --plan sprites.json --only ref            # まず基準の絵1枚
python3 gen_images.py gen $E --plan sprites.json --only 03a,07a,13a    # 見本3人(a)
python3 gen_images.py gen $E --plan sprites.json --only 03b,03c        # 1人ぶんの b・c(同じ人に見えるかを先に見る)
python3 gen_images.py check $E --plan sprites.json                     # 切り抜きと一覧(check/sprites.jpg)
python3 gen_images.py approve|reject $E --plan sprites.json --only ...  # 目視のあと
python3 gen_images.py gen $E --plan sprites.json                       # 残り(a→b→c の順)。上限の表示が出たら止まる
```

- 1枚ずつ作る。1枚につき作り直しは3回まで。利用上限の表示が出たら止めて、解除を待つ(回避しない)。
- PCからクラウドへの絵の運び方は未定(git で push、またはPC側で動画まで作る)。つながってから決める。
- PCがつながる前に絵柄だけ確かめたいとき: 依頼者がスマホのChatGPTで `episodes/005-kouda-since-1995/sprite-paste.md` の指示文を貼って作り、会話に貼る(やるかどうかは依頼者が決める。受け取りと取り込みは未確認)。

## 動画の書き出し方(縦長)

```
cd .claude/skills/dasen-real/scripts && python3 fetch_fonts.py
E=/home/user/-/baseball-rap/episodes/005-kouda-since-1995
python3 render_shorts.py --episode-dir $E [--audio 曲.mp3] --out <出力先のフォルダ> --jobs 4     # <出力先>/video.mp4 と timing.json ができる
# 確認用: --stills 9.6,12.3 / --start 7 --length 18 --height 960
# 使われるのは、目視で合格(approved)にした絵だけ。試し見は --allow-pending(画面に「公開不可」と出る)
# 絵が無い人は「画像待ち」の影になり、1コマ目から「公開不可」と出る
```

### 試作の作り直し方(仮の絵・音なし。依頼者に送った物)
```
SP=<一時フォルダ>; cp -r $E $SP/ep                                   # 本番のフォルダでやらない
python3 sprite.py mock $SP/ep && python3 gen_images.py gen $SP/ep --plan sprites.json --engine mock --from $SP/ep/sprites_mock
python3 render_shorts.py --episode-dir $SP/ep --out $SP/full --crf 22 --jobs 4 --allow-pending   # 約75秒でできた
# 音つき: --audio baseball-rap/out/005/005_takeD.mp3 を足す(軽い版は --height 1280 --crf 24)
```

試験用の仮の絵: `python3 sprite.py mock <コピーしたフォルダ>` → `gen_images.py gen <同> --plan sprites.json --engine mock --from <同>/sprites_mock`
(本番のフォルダでやらない。仮の絵が進行表に混じる)

## 書き出し方(横長の旧版。使わない)

```
cd .claude/skills/dasen-real/scripts && bash fetch_fonts.sh
E=/home/user/-/baseball-rap/episodes/005-kouda-since-1995
python3 render_chara.py --episode $E/episode.json --lyrics $E/lyrics.txt \
  --alignment $E/alignment.json [--audio 曲.mp3] --out <出力先> --height 1440 --jobs 4
```

## 作り直し方(作業場が新しくなったとき)

- フォント: `python3 .claude/skills/dasen-real/scripts/fetch_fonts.py` で取り直す(Gitには入れていない)。足りない字はOSの日本語ゴシック体を道具が探す。
- 001〜004 の曲の音声は一時フォルダにしか無い(ダウンロードクレジットを使って取った物)。消えていたら、取り直す前に依頼者に聞く。
- 動画の書き出し先 `baseball-rap/out/` は Git に入れていない。必要なら書き出し直す。

## 依頼者の返事待ち(勝手に進めない)

- **自宅PCの接続**(Claude デスクトップアプリ → 設定 → Claude Code → Remote Control でフォルダを選ぶ)。これが無いと、本物の絵が作れない
- ひげなどの見た目の未確認点(見本の絵ができた時に)
- 試作(仮の絵・音なし)を見ての感想(画面の流れ、演出)
- 曲(テイクD)を聴いてもらう: https://suno.com/song/45b54411-9780-47b4-9372-e57bf5ee420f (動画では100.58秒で切る)

- Suno のダウンロードクレジット(残り4)を、これ以上使うかどうか(使う前に必ず聞く)
- 音つきの試作を聴いての感想(名前の読み、終わり方)
- 001・002 の曲を新しい構成で作り直すかどうか
- YouTube の下書きの差し替えと公開
