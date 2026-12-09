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

- コマンドは `python3` ではなく `python`(または `py`)。
- Codex の場所は道具が探す。見つからないと言われたら、`codex --version` が通るかを確かめ、別の場所なら環境変数 `CODEX_BIN` にその場所を入れる。
- 文字化けや `UnicodeEncodeError` が出たら、`$env:PYTHONUTF8=1`(PowerShell)を付けて動かし、どの道具で出たかを `lessons.md` に書く。
- 古い道具 `render_video.py`・`render_spirits.py` は Windows では動かないおそれがある(使わない)。動画は `render_shorts.py`。

## まだ確かめていないこと(PC側で初めて分かる)

- Windows で `check_env.py`・`fetch_fonts.py`・書体の自動検出(游ゴシック/メイリオ)が動くか。文字コードの対策(表示を UTF-8 にそろえる `utf8io.py` など)は、クラウドの厳しい条件の試験だけで、実機では未実行。
- Codex で本当に絵ができるか。指示文は標準入力で渡す形(`codex exec … -i 画像 … -- -`)にしてあり、本物の Codex 0.175.0 で受け付けまでは確かめた(クラウドは通信できないので、絵の生成は未確認)。最初の ref と 03a で `logs/codex_<番号>.txt` を見る。
- Codex が「人の承認」を求めて止まらないか。止まったら、設定を変えずに依頼者に相談する。
- 指示文どおりの絵柄(2.3頭身のフィギュア、単色の緑)が出るか。同じ人に見えるか。
- 分かったことは `.claude/skills/dasen-real/references/lessons.md` に書く。
