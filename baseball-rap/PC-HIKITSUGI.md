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

## 動画を書き出す段階になったら(PCに足りない物)

- このPCには ffmpeg・ffprobe と表示用の書体(5個)が無い(12-09 の確認)。**入れる前に、依頼者に聞く。**
  - ffmpeg の入れ方の例: `winget install --id Gyan.FFmpeg -e`(無料。入れたあと、ターミナルを開き直すと使える)。
  - 書体: `fetch_fonts.py` が無料の書体5個を `assets/fonts/` に取ってくる(OSには入れない)。足りない字は、OSの游ゴシック/メイリオを道具が探す。
- 曲は `baseball-rap/out/005/005_takeD.mp3` に置く(依頼者が持っている。Suno から取り直さない)。
- 作業フォルダは OneDrive の同期の中。動画(1本 数十〜100MB)も同期されるので、出力先は依頼者と決める。
- PCに入れたくない場合は、絵(切り抜き)をクラウドへ運んで、クラウドで書き出す道もある(運び方は依頼者が決める。リポジトリは公開設定)。

## まだ確かめていないこと(PC側で初めて分かる)

- Windows で `check_env.py`・`fetch_fonts.py`・書体の自動検出(游ゴシック/メイリオ)が動くか。文字コードの対策(表示を UTF-8 にそろえる `utf8io.py` など)は、クラウドの厳しい条件の試験だけで、実機では未実行。
- (確認済み・12-09 夜)Codex アプリ同梱の codex.exe で、見本6枚ができた。参照画像と指示文が届き、b・c が a と同じ人に見えた。
- 量産で、Codex が「人の承認」を求めて止まらないか。止まったら、設定を変えずに依頼者に相談する。
- 目線を投手・打者の側へ向ける指示の書き方(見本では3人とも向かなかった)。直すと依頼者が決めたら、`episode.json` に `"sprite_gaze": "opponent"` を足して `plan_sprites.py` を動かし、03a・07a・13a を作り直して前の絵と並べて見せる(`sprite.md` の3)。直すかどうかを、こちらで決めない。
- 量産(残り34枚)で、指示文どおりの絵柄が保たれるか。ほかの人の b・c も同じ人に見えるか。
- 分かったことは `.claude/skills/dasen-real/references/lessons.md` に書く。
