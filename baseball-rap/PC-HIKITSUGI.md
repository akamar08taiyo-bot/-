# 自宅PCの Claude Code への引き継ぎ(2026-12-09)

クラウドのセッションから自宅PC(Windows)のフォルダが使えなかったため(Remote Control に登録・許可・再起動まで済んだが「クラウドには使わせない」のまま。原因は不明)、PCの上で動く Claude Code で続ける。

## 依頼者がすること(1回だけ)

1. Claude デスクトップアプリで、Claude Code の画面(「Code」など)を開き、作業フォルダに **デスクトップの `dasen`** を選んで、新しいセッションを始める。
   - 画面の名前は版によって違うかもしれない。見つからなければ、スクリーンショットをクラウドのセッションに貼る。
2. 下の「最初に貼る文」を、そのまま貼って送る。
3. 途中で「入れてよいか」「使ってよいか」と聞かれたら、内容を見て答える(勝手には入れない決まりにしてある)。

## 最初に貼る文

```
このフォルダ(dasen)で、野球の「最強打線ラップ」ショート動画の続きをします。説明は日本語で、短い途中経過を出しながら進めてください。

1. このフォルダが空なら、作業ブランチを取ってきてください:
   git clone -b claude/hopeful-pasteur-acm1p9 https://github.com/akamar08taiyo-bot/- .
   (git が無ければ、入れてよいか私に聞いてください)
2. CLAUDE.md、baseball-rap/NOW.md、baseball-rap/PC-HIKITSUGI.md、.claude/skills/dasen-real/SKILL.md を読んでください。
3. python .claude/skills/dasen-real/scripts/check_env.py で、足りない物を調べてください。足りない物は、入れる前に必ず私に聞いてください。
4. そろったら、dasen-real の STEP 2 の見本づくりだけを進めてください:
   基準の絵(ref)→ 03a・07a・13a → 03b・03c。1枚ずつ。できたら一覧を見せて、そこで止まってください。量産は私が見てからです。
```

## PC側のセッションが守ること(CLAUDE.md とスキルの決まりの要点)

- **追加課金なし。** Codex は ChatGPT ログインだけで使う(`codex login status` に ChatGPT と出ること)。APIキーは使わない(`gen_images.py` が `OPENAI_API_KEY` を外して呼ぶ)。利用上限の表示が出たら止めて、解除を待つ。回避しない。
- **依頼者のPCに物を入れる前に聞く**(git、Python、Pillow、numpy、ffmpeg、フォントなど)。ログインの操作は依頼者本人がする。
- 1枚につき作り直しは3回まで。
- **見本(ref+03a・07a・13a+03b・03c)を依頼者に見せてから量産する。**
- YouTube への公開、課金、数に限りのあるクレジット(Suno のダウンロードは残り4)は、依頼者の承認があるときだけ。
- **このリポジトリは公開設定。** 曲の mp3 は Git に入れない。絵(合計で数十MB)を Git に入れるかは、入れる前に依頼者に聞く。
- 動画に使われるのは、目視で合格(approved)にした絵だけ。
- 区切りごとに `baseball-rap/NOW.md` を更新して、コミットと push(GitHub への書き込みができない場合は、依頼者に伝える)。

## 曲のファイル

- テイクD の mp3 は、クラウドのセッションから依頼者に渡してある(「005_takeD.mp3」)。PC側で動画を書き出すときは、それを `baseball-rap/out/005/005_takeD.mp3` に置く。**Suno から取り直さない**(クレジットを使う)。

## 動かすときの注意(Windows)

- `python` や `py` が当てにならないことがある(このPCでは Store の案内を呼んだ)。Python 本体の場所(`%LOCALAPPDATA%\Programs\Python\Python311\python.exe`)を直接指定するか、`py -3.11 <道具>` で動かす。
- Codex の場所は道具が探す(`codexbin.py`。Codex アプリ同梱の codex.exe も)。別の場所なら環境変数 `DASEN_CODEX` にその場所を入れる。
- クラウド側でも道具を直すことがある。**作業を始めるとき、まず `git pull`** で取りこむ。
- 文字化けや `UnicodeEncodeError` が出たら、`$env:PYTHONUTF8=1`(PowerShell)を付けて動かし、どの道具で出たかを `lessons.md` に書く。
- 古い道具 `render_video.py`・`render_spirits.py` は Windows では動かないおそれがある(使わない)。動画は `render_shorts.py`。

## 動画を書き出す段階になったら(PCで書き出す。依頼者が決めた 2026-12-10)

依頼者は「PCに ffmpeg と書体を入れて、PCで書き出す」を選んだ(絵を外に出さないため)。それでも、**入れる直前に依頼者に一言確かめる**(何を、どこに入れるか)。
絵(`sprites/`・`sprites_src/`)は Git から外す設定にした(`baseball-rap/.gitignore`)。Git に入れない。

```
PY="$LOCALAPPDATA/Programs/Python/Python311/python.exe"     # python / py は当てにならない(上の注意)
S=.claude/skills/dasen-real/scripts; E=baseball-rap/episodes/005-kouda-since-1995
# 1) ffmpeg(無料): 依頼者に確かめてから
winget install --id Gyan.FFmpeg -e
#    いま動いている Claude Code には新しい PATH が届かないので、その場で足す(Git Bash。場所は未確認。無ければ探す)
export PATH="$(cygpath "$LOCALAPPDATA")/Microsoft/WinGet/Links:$PATH"; ffmpeg -version | head -1
# 2) 表示用の書体(無料・5個。OSには入れず assets/fonts/ に置く): 依頼者に確かめてから
"$PY" $S/fetch_fonts.py
"$PY" $S/check_env.py                       # ffmpeg・ffprobe・書体が ○ になるか
# 3) 曲: baseball-rap/out/005/005_takeD.mp3 に置く(依頼者が持っている。Suno から取り直さない)
# 4) 試し(15秒・軽い。公開不可の表示つき): 文字化け・書体・絵の位置・切り抜きのふちを見る
"$PY" $S/render_shorts.py --episode-dir $E --audio baseball-rap/out/005/005_takeD.mp3 --out baseball-rap/out/005/try \
     --start 20 --length 15 --height 960 --allow-pending
# 5) 目視検品で合格(approve)にしたあと、本番(使われるのは approved の絵だけ)
"$PY" $S/render_shorts.py --episode-dir $E --audio baseball-rap/out/005/005_takeD.mp3 --out baseball-rap/out/005/v1 --jobs 4
```

- 曲を切る位置(100.58秒)・テンポ・歌い出しは `episode.json` から道具が読む。付け足す物は無い。
- 書き出したら、コマを取り出して見る(打者・投手・最初・最後。`dasen-real/references/qa.md`)。画面に「公開不可」と出ていたら、目視前の絵か、絵の無い人が残っている。
- 出力の `baseball-rap/out/` は Git に入らない。ただし作業フォルダは OneDrive の同期の中なので、動画(1本 数十〜100MB)も同期される。気になるなら置き場所を依頼者に聞く。
- Windows で書き出すのは初めて(書体の自動検出、分けて描いてつなぐ所、日本語の場所)。止まったら、どこで止まったかを `lessons.md` に書く。

## まだ確かめていないこと(PC側で初めて分かる)

- Windows で `check_env.py`・`fetch_fonts.py`・書体の自動検出(游ゴシック/メイリオ)が動くか。文字コードの対策(表示を UTF-8 にそろえる `utf8io.py` など)は、クラウドの厳しい条件の試験だけで、実機では未実行。
- (確認済み・12-09 夜)Codex アプリ同梱の codex.exe で、見本6枚ができた。参照画像と指示文が届き、b・c が a と同じ人に見えた。
- 量産で、Codex が「人の承認」を求めて止まらないか。止まったら、設定を変えずに依頼者に相談する。
- 目線を投手・打者の側へ向ける指示の書き方(見本では3人とも向かなかった)。直すと依頼者が決めたら、`episode.json` に `"sprite_gaze": "opponent"` を足して `plan_sprites.py` を動かし、03a・07a・13a を作り直して前の絵と並べて見せる(`sprite.md` の3)。直すかどうかを、こちらで決めない。
- 量産(残り34枚)で、指示文どおりの絵柄が保たれるか。ほかの人の b・c も同じ人に見えるか。
- 分かったことは `.claude/skills/dasen-real/references/lessons.md` に書く。
